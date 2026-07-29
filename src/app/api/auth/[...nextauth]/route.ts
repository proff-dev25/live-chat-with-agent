// app/api/auth/[...nextauth]/route.ts
import { handlers } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { slidingWindowGPRL } from "@/lib/server/redis/ratelimit";
const { GET:nextAuthGet, POST: nextAuthPost } = handlers;

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  console.log("loginTryLimit",ip)
  const success  = await slidingWindowGPRL("loginTryLimit",ip).isAllowed();

  if (!success) {
    return NextResponse.json(
      { error: "Too many login attempts. Try again later." },
      { status: 429 }
    );
  }

  // Delegate to NextAuth’s POST handler
  return nextAuthPost(req);
}

export const GET = nextAuthGet;
