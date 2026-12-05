import {
  CryptoDigestAlgorithm,
  CryptoEncoding,
  digestStringAsync,
  getRandomBytesAsync,
} from 'expo-crypto';

const ITERATIONS = 1_000;

export interface CredentialHash {
  salt: string;
  hash: string;
  iterations: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashCredential(password: string, saltHex?: string): Promise<CredentialHash> {
  const salt = saltHex ?? bytesToHex(await getRandomBytesAsync(16));
  const hash = await stretch(`${salt}:${password}`, ITERATIONS);
  return { salt, hash, iterations: ITERATIONS };
}

export async function verifyCredential(
  password: string,
  stored: CredentialHash,
): Promise<boolean> {
  const candidate = await stretch(`${stored.salt}:${password}`, stored.iterations);
  return constantTimeEqual(candidate, stored.hash);
}

async function stretch(seed: string, iterations: number): Promise<string> {
  let value = seed;
  for (let i = 0; i < iterations; i++) {
    value = await digestStringAsync(CryptoDigestAlgorithm.SHA256, value, {
      encoding: CryptoEncoding.HEX,
    });
  }
  return value;
}
