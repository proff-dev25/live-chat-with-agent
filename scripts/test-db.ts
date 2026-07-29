// import prisma from '../lib/prisma'

import {prisma} from "@/lib/server/prisma";

import { slidingWindowGPRL } from "../src/lib/server/redis/ratelimit";

async function sleep(ms:number){
  return new Promise(res=>{
    setTimeout(res,ms)
  })
}
function generateRandomString(length:number) {
  return Math.random().toString(36).substring(2, 2 + length);
}

console.log(generateRandomString(10)); // Example output: "a9k3x7zq1p"


async function testConnection() {
  try {
    await prisma.$connect()
    console.log("✅ Database connected successfully!")

    // Test query
    const result = await prisma.$queryRaw`SELECT 1 as test`
    console.log("✅ Test query successful:", result)

    await prisma.$disconnect()
  } catch (error) {
    console.error("❌ Database connection failed:", error)
  }
}

LoginRateLimit()

async function LoginRateLimit() {
  try {
    const ip=generateRandomString(16)
    const sw_GPRL=slidingWindowGPRL('clientChatRateLimit',ip);
    if(await sw_GPRL.isAllowed()===true){
      console.log('Initial Rate acceptance success.')
    }
    for(let i=0;i<3;i++){
      await sw_GPRL.isAllowed()
    }
    if(await sw_GPRL.isAllowed()===false){
      console.log("Rate did excide.")
    }
    
  } catch (error) {
    console.error(error)
  }
}