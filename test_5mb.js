require("dotenv").config();
const {
    Client,
    TopicCreateTransaction,
    TopicMessageSubmitTransaction,
    TopicMessageQuery,
    PrivateKey,
    AccountId,
} = require("@hashgraph/sdk");

async function main() {
    const operatorId = process.env.OPERATOR_ID;
    const operatorKey = process.env.OPERATOR_KEY;

    if (!operatorId || !operatorKey) {
        throw new Error("Environment variables OPERATOR_ID and OPERATOR_KEY must be present");
    }

    const client = Client.forTestnet();

    // Handle key parsing
    if (operatorKey.startsWith("0x")) {
        try {
            client.setOperator(AccountId.fromString(operatorId), PrivateKey.fromStringECDSA(operatorKey));
        } catch (err) {
            console.log("Failed to parse as ECDSA, trying default...");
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

    // Subscribe to monitor progress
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

    // 5MB / 1KB chunks = ~5120 chunks
    const expectedChunks = Math.ceil(targetSizeBytes / 1024);
    console.log(`Payload size: ${message5MB.length} bytes. Expected chunks: ~${expectedChunks}`);

    console.log("\n--- Starting 5MB Chunking Test ---");
    console.log(`Setting maxChunks to ${expectedChunks + 100}`);

    const startTime = Date.now();

    try {
        const transaction = new TopicMessageSubmitTransaction()
            .setTopicId(topicId)
            .setMessage(message5MB)
            .setMaxChunks(expectedChunks + 100); // Give some buffer

        console.log("Executing transaction (this may take a while)...");

        // The SDK executes chunks sequentially. 
        // This might take several minutes for 5000+ chunks.
        const response = await transaction.execute(client);

        console.log("Transaction submitted. Waiting for receipt...");
        const txReceipt = await response.getReceipt(client);

        const duration = (Date.now() - startTime) / 1000;
        console.log(`Test Result: SUCCESS`);
        console.log(`Time taken: ${duration} seconds`);
        console.log(`Transaction Status: ${txReceipt.status.toString()}`);

    } catch (error) {
        const duration = (Date.now() - startTime) / 1000;
        console.error(`Test Result: FAILED after ${duration}s`);
        console.error(error);
    }

    // Allow some time for the subscriber to potentially pick it up (though it might be slow to reassemble)
    console.log("Waiting 30 seconds for mirror node to report reception...");
    await new Promise((resolve) => setTimeout(resolve, 30000));
    process.exit(0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
