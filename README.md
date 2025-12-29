# Hedera Consensus Service (HCS) Chunking Examples

This repository contains examples and tests for **HCS Message Chunking** using the Hedera JavaScript SDK. It demonstrates how to send large messages that exceed the single Hedera transaction size limit (6KB) by automatically splitting them into multiple chunks.

## Prerequisites

- [Node.js](https://nodejs.org/) (v14 or higher)
- A Hedera Testnet account (You can get one at [portal.hedera.com](https://portal.hedera.com/))

## Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/ed-marquez/hedera-example-hcs-chunking-test.git
   cd hedera-example-hcs-chunking-test
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   Copy `.env.sample` to `.env` and fill in your Hedera Testnet credentials:
   ```bash
   cp .env.sample .env
   ```
   Edit `.env`:
   ```
   OPERATOR_ID=0.0.xxxx
   OPERATOR_KEY=302e...
   ```

## Scripts

The repository includes several scripts to demonstrate different aspects of HCS chunking:

- **`index.js`**: A basic demonstration of HCS chunking. It creates a topic and sends messages of 25KB and 80KB, showing how to use `setMaxChunks()`.
- **`test_5mb.js`**: A stress test that sends a 5MB payload (approximately 5,120 chunks) sequentially.
- **`test_5mb_parallel.js`**: An advanced example that attempts to submit 5MB worth of chunks in parallel batches to speed up the process.
- **`check_status.js`**: A small utility to look up the meaning of Hedera status codes.

## Usage

Run any of the scripts using Node:

```bash
node index.js
```

```bash
node test_5mb.js
```

## How Chunking Works

When a message is too large for a single transaction, the Hedera SDK can split it into chunks. Each chunk is a separate `TopicMessageSubmitTransaction`. The mirror nodes are responsible for reassembling these chunks based on the chunk metadata (total chunks, index, and initial transaction ID) provided in each transaction.

In the SDK, you enable this by:
1. Setting the message with `.setMessage()`.
2. Defining the maximum number of chunks allowed with `.setMaxChunks()`.

```javascript
const transaction = new TopicMessageSubmitTransaction()
    .setTopicId(topicId)
    .setMessage(largeMessage)
    .setMaxChunks(100); // Adjust based on message size
```

## License

ISC
