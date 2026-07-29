import "server-only";

import Redis from "ioredis";

const redis_connection = new Redis({
  host: process.env.REDIS_HOST ?? "localhost",
  port: Number(process.env.REDIS_PORT ?? 6379),
});


export function safeKey(prefix:string,unsafe_key:string) {
  const normalized = String(unsafe_key).toLowerCase().replace(/[^a-z\.0-9_-]/g, "-");

  return `${prefix}:${normalized}`;
}


export function getConnection(){
  return redis_connection
}