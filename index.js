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
        throw new Error(
            "Environment variables OPERATOR_ID and OPERATOR_KEY must be present"
        );
    }

    const client = Client.forTestnet();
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
    let txResponse = await new TopicCreateTransaction().execute(client);
    let receipt = await txResponse.getReceipt(client);
    let topicId = receipt.topicId;

    console.log(`Created new topic: ${topicId}`);

    // Wait 5s for propagation
    await new Promise((resolve) => setTimeout(resolve, 5000));

    // Subscribe to the topic to verify messages
    new TopicMessageQuery()
        .setTopicId(topicId)
        .subscribe(client, null, (message) => {
            let messageAsString = Buffer.from(message.contents).toString();
            // Just log the length to keep output clean
            console.log(
                `Received message: sequence ${message.sequenceNumber}, size: ${messageAsString.length} bytes, chunks: ${message.chunks.length}`
            );
            console.log(`Running Hash: ${Buffer.from(message.runningHash).toString('hex')}`);
        });

    console.log("Subscribed to topic.");

    // Generation function for large string
    const generateLargeString = (sizeInKiloBytes) => {
        return "a".repeat(1024 * sizeInKiloBytes);
    };

    // Test 1: Try to send 25KB with default settings (should fail if limit is 20 chunks of 1KB)
    // Default max chunks is 20. Default chunk size is 1024 bytes.
    // 1024 * 20 = 20480 bytes.
    console.log("\n--- Test 1: Sending 25KB message with default limits (Constraint: 20 chunks) ---");
    const message25k = generateLargeString(25);

    try {
        const transaction = new TopicMessageSubmitTransaction()
            .setTopicId(topicId)
            .setMessage(message25k);

        // Attempt to execute
        const response = await transaction.execute(client);
        await response.getReceipt(client);
        console.log("Test 1 Result: Success (Unexpected if strict default limit applies)");
    } catch (error) {
        console.log(`Test 1 Result: Failed as expected. Error: ${error.message}`);
    }

    // Test 2: Try to send 25KB with increased chunk limit
    console.log("\n--- Test 2: Sending 25KB message with setMaxChunks(30) ---");
    try {
        const transaction = new TopicMessageSubmitTransaction()
            .setTopicId(topicId)
            .setMessage(message25k)
            .setMaxChunks(30); // Allow up to 30 chunks

        const response = await transaction.execute(client);
        await response.getReceipt(client);
        console.log("Test 2 Result: Success");
    } catch (error) {
        console.error("Test 2 Result: Failed", error);
    }

    // Test 3: Push the limits - 80KB
    console.log("\n--- Test 3: Sending 80KB message with setMaxChunks(100) ---");
    const message80k = generateLargeString(80);
    try {
        const transaction = new TopicMessageSubmitTransaction()
            .setTopicId(topicId)
            .setMessage(message80k)
            .setMaxChunks(100);

        const response = await transaction.execute(client);
        await response.getReceipt(client);
        console.log("Test 3 Result: Success");
    } catch (error) {
        console.error("Test 3 Result: Failed", error);
    }

    // Wait a bit for messages to be received by subscriber
    await new Promise((resolve) => setTimeout(resolve, 10000));
    process.exit(0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
