import { getNextGuestReferenceNumber } from "@/lib/guest-display";
import {
  applyGuestSessionCookie,
  getGuestSessionFromRequest,
} from "@/lib/guest-auth";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { prisma } from "@/lib/server/prisma";
import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { z } from "zod";

const conversationSchema = z.object({
  browserSessionId: z.string().min(1).optional(),
  guestUserId: z.string().cuid().optional().nullable(),
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phoneNumber: z.string().min(1).optional(),
});

async function applyProfileUpdates(
  userId: string,
  data: { name?: string; email?: string; phoneNumber?: string }
) {
  const updateData: {
    name?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } = {};

  if (data.name) updateData.name = data.name;
  if (data.phoneNumber) updateData.phoneNumber = data.phoneNumber;

  if (data.email) {
    const emailOwner = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    // Never steal another account's email (blocks conversation takeover).
    if (!emailOwner || emailOwner.id === userId) {
      updateData.email = data.email;
    }
  }

  if (Object.keys(updateData).length === 0) {
    return prisma.user.findUniqueOrThrow({ where: { id: userId } });
  }

  return prisma.user.update({
    where: { id: userId },
    data: updateData,
  });
}

export async function POST(req: Request) {
  const session = await auth();
  const authUserId = session?.user?.id;

  const json = await req.json().catch(() => null);
  const parseResult = conversationSchema.safeParse(json);

  if (!parseResult.success) {
    return NextResponse.json({ error: "Invalid chat request" }, { status: 400 });
  }

  const { browserSessionId, guestUserId, name, email: rawEmail, phoneNumber } =
    parseResult.data;
  const email = rawEmail ? rawEmail.toLowerCase() : undefined;
  const guestCookie = getGuestSessionFromRequest(req);

  let guestUser = null;

  // 1) Signed-in customer
  if (authUserId) {
    guestUser = await prisma.user.findUnique({
      where: { id: authUserId },
    });
  }

  // 2) Signed guest cookie (trusted) — cookie wins over client-supplied guestUserId
  if (!guestUser && guestCookie) {
    guestUser = await prisma.user.findUnique({
      where: { id: guestCookie.guestUserId },
    });
    if (
      guestUser &&
      browserSessionId &&
      guestUser.browserSessionId &&
      guestUser.browserSessionId !== browserSessionId &&
      guestCookie.browserSessionId !== browserSessionId
    ) {
      // Cookie/user out of sync with this browser — fall through
      guestUser = null;
    }
  }

  // 3) Returning guest by browserSessionId only (never by email alone)
  if (!guestUser && browserSessionId) {
    guestUser = await prisma.user.findUnique({
      where: { browserSessionId },
    });
  }

  // 4) Client-supplied guestUserId only if it matches browserSessionId on that user
  if (!guestUser && guestUserId && browserSessionId) {
    const claimed = await prisma.user.findUnique({
      where: { id: guestUserId },
    });
    if (claimed?.browserSessionId === browserSessionId) {
      guestUser = claimed;
    }
  }

  if (guestUser && browserSessionId && guestUser.browserSessionId !== browserSessionId) {
    guestUser = await prisma.user.update({
      where: { id: guestUser.id },
      data: { browserSessionId },
    });
  }

  if (guestUser && (name || email || phoneNumber)) {
    guestUser = await applyProfileUpdates(guestUser.id, {
      name,
      email,
      phoneNumber,
    });
  }

  if (!guestUser) {
    if (!browserSessionId) {
      return NextResponse.json(
        { error: "Missing browserSessionId or valid guest session" },
        { status: 400 }
      );
    }

    // Do not create a user under an email that already belongs to someone else.
    if (email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (emailTaken) {
        return NextResponse.json(
          { error: "Email already registered. Please sign in to continue." },
          { status: 409 }
        );
      }
    }

    guestUser = await prisma.$transaction(async (tx) => {
      const guestReferenceNumber = await getNextGuestReferenceNumber(tx);
      return tx.user.create({
        data: {
          browserSessionId,
          role: "CUSTOMER",
          guestReferenceNumber,
          ...(name ? { name } : {}),
          ...(email ? { email } : {}),
          ...(phoneNumber ? { phoneNumber } : {}),
        },
      });
    });
  }

  // Backfill ref for legacy guests created before reference numbers existed
  if (guestUser.guestReferenceNumber == null && !guestUser.email) {
    guestUser = await prisma.$transaction(async (tx) => {
      const guestReferenceNumber = await getNextGuestReferenceNumber(tx);
      return tx.user.update({
        where: { id: guestUser!.id },
        data: { guestReferenceNumber },
      });
    });
  }

  const existingConversation = await prisma.conversation.findFirst({
    where: {
      participants: {
        some: {
          userId: guestUser.id,
        },
      },
      status: {
        in: ["WAITING", "ACTIVE"],
      },
    },
    orderBy: {
      updatedAt: "desc",
    },
    include: {
      ...conversationParticipantInclude,
      _count: {
        select: { messages: true },
      },
    },
  });

  const sessionBrowserId =
    browserSessionId || guestUser.browserSessionId || guestCookie?.browserSessionId;

  if (existingConversation) {
    const response = NextResponse.json({
      guestUserId: guestUser.id,
      guestReferenceNumber: guestUser.guestReferenceNumber,
      browserSessionId: guestUser.browserSessionId,
      conversation: existingConversation,
      messageCount: existingConversation._count?.messages ?? 0,
    });
    if (!authUserId && sessionBrowserId) {
      applyGuestSessionCookie(response, guestUser.id, sessionBrowserId);
    }
    return response;
  }

  const conversation = await prisma.conversation.create({
    data: {
      participants: {
        create: [{ userId: guestUser.id }],
      },
    },
    include: {
      ...conversationParticipantInclude,
      _count: {
        select: { messages: true },
      },
    },
  });

  const response = NextResponse.json({
    guestUserId: guestUser.id,
    guestReferenceNumber: guestUser.guestReferenceNumber,
    browserSessionId: guestUser.browserSessionId,
    conversation,
    messageCount: conversation._count?.messages ?? 0,
  });
  if (!authUserId && sessionBrowserId) {
    applyGuestSessionCookie(response, guestUser.id, sessionBrowserId);
  }
  return response;
}
