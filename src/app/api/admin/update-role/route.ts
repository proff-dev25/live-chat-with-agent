import { auth } from "@/auth";
import { prisma } from "@/lib/server/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";

const updateRoleSchema = z.object({
  userId: z.string().cuid(),
  role: z.enum(["CUSTOMER", "AGENT", "ADMIN"]),
});

export async function POST(req: Request) {
  const session = await auth();

  if (session?.user?.role !== "ADMIN") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateRoleSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid role update payload" }, { status: 400 });
  }

  const { userId, role } = parsed.data;

  // Prevent an admin from locking themselves out of the last admin seat unintentionally.
  if (session.user.id === userId && role !== "ADMIN") {
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    if (adminCount <= 1) {
      return NextResponse.json(
        { message: "Cannot demote the only admin account" },
        { status: 400 }
      );
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: { role },
  });

  return NextResponse.json({ success: true });
}
