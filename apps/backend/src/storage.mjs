import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import crypto from 'crypto';

const REGION = process.env.AWS_REGION || 'eu-west-1';
const TABLE = process.env.DYNAMO_TABLE;

const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

export async function savePreference({ email, city }) {
  if (!TABLE) throw new Error('DYNAMO_TABLE env var not set');
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const cmd = new PutCommand({
    TableName: TABLE,
    Item: { id, email, city, createdAt }
  });

  await client.send(cmd);
}
