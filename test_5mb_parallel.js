require("dotenv").config();
const {
    Client,
    TopicCreateTransaction,
    TopicMessageSubmitTransaction,
    TopicMessageQuery,
    PrivateKey,
    AccountId,
    Transaction,
} = require("@hashgraph/sdk");
const { proto } = require("@hiero-ledger/proto");

async function main() {
    const operatorId = process.env.OPERATOR_ID;
    const operatorKey = process.env.OPERATOR_KEY;

    if (!operatorId || !operatorKey) {
        throw new Error("Environment variables OPERATOR_ID and OPERATOR_KEY must be present");
    }

    const client = Client.forTestnet();

    if (operatorKey.startsWith("0x")) {
        try {
            client.setOperator(AccountId.fromString(operatorId), PrivateKey.fromStringECDSA(operatorKey));
        } catch (err) {
            client.setOperator(AccountId.fromString(operatorId), PrivateKey.fromString(operatorKey));
        }
    } else {
        client.setOperator(AccountId.fromString(operatorId), PrivateKey.fromString(operatorKey));
    }

    // Create a new topic
    console.log("Creating topic...");
    let txResponse = await new TopicCreateTransaction().execute(client);
    let receipt = await txResponse.getReceipt(client);
    let topicId = receipt.topicId;
    console.log(`Created new topic: ${topicId}`);

    // Subscribe
    console.log("Subscribing to topic...");
    new TopicMessageQuery()
        .setTopicId(topicId)
        .subscribe(client, null, (message) => {
            let size = message.contents.length;
            console.log(
                `Received COMPLETE message: sequence ${message.sequenceNumber}, size: ${size} bytes, chunks: ${message.chunks.length}`
            );
        });

    // Generate 5MB string
    console.log("Generating 5MB payload...");
    const targetSizeMB = 5;
    const targetSizeBytes = targetSizeMB * 1024 * 1024;
    const message5MB = "a".repeat(targetSizeBytes);

    const expectedChunks = Math.ceil(targetSizeBytes / 1024);
    console.log(`Payload size: ${message5MB.length} bytes. Expected chunks: ~${expectedChunks}`);

    console.log("\n--- Starting 5MB Parallel Chunking Test ---");
    console.log("Submitting chunks in parallel (without waiting for receipts)...");

    const startTime = Date.now();

    try {
        const transaction = new TopicMessageSubmitTransaction()
            .setTopicId(topicId)
            .setMessage(message5MB)
            .setMaxChunks(expectedChunks + 1000);

        // Freeze generates all chunk transactions internally
        transaction.freezeWith(client);

        // Sign all chunks with operator key
        await transaction.signWithOperator(client);

        // Get the list of signed transactions
        // Note: signedTransactions contains entries for ALL nodes for EACH chunk.
        // We only need to submit one valid transaction per chunk.
        const allSignedTxs = transaction._signedTransactions.list;
        const nodeCount = transaction._nodeAccountIds.length;

        const signedTxs = [];
        for (let i = 0; i < allSignedTxs.length; i += nodeCount) {
            signedTxs.push(allSignedTxs[i]);
        }

        console.log(`Prepared ${allSignedTxs.length} signed txs. Filtered to ${signedTxs.length} unique chunks.`);
        console.log(`Launching parallel execution...`);

        // Execute all chunks in parallel
        // We limit concurrency slightly to avoid blowing up the network library or rate limits immediately
        // although "Order is not important" so validStart order doesn't technically matter for *submission*,
        // but the transaction IDs must be valid. They are already set in the signedTxs.

        // Batch execution helper
        const batchSize = 100; // Submit 100 at a time to avoid EMFILE or overload

        for (let i = 0; i < signedTxs.length; i += batchSize) {
            const batch = signedTxs.slice(i, i + batchSize);
            await Promise.all(batch.map(async (stx, idx) => {
                // Re-wrap each signed chunk into a standalone Transaction object
                const stxBytes = proto.SignedTransaction.encode(stx).finish();
                const txProto = {
                    signedTransactionBytes: stxBytes
                };
                const txBytes = proto.Transaction.encode(txProto).finish();

                const singleTx = Transaction.fromBytes(txBytes);

                try {
                    // Execute without waiting for receipt (just precheck)
                    await singleTx.execute(client);
                } catch (e) {
                    console.error(`Error submitting chunk ${i + idx + 1}: ${e.message}`);
                    // Continue
                }
            }));

            if (i % 1000 === 0) {
                console.log(`Submitted ${Math.min(i + batchSize, signedTxs.length)} / ${signedTxs.length} chunks...`);
            }
        }

        const duration = (Date.now() - startTime) / 1000;
        console.log(`All chunks submitted in ${duration} seconds.`);

    } catch (error) {
        const duration = (Date.now() - startTime) / 1000;
        console.error(`Test Result: FAILED after ${duration}s`);
        console.error(error);
    }

    console.log("Waiting 60 seconds for mirror node to report reception...");
    await new Promise((resolve) => setTimeout(resolve, 60000));
    process.exit(0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
