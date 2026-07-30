import { auth } from "@/auth"
import {
  DEFAULT_ADMIN_PAGE_SIZE,
  paginatedResponse,
  parsePaginationParams,
} from "@/lib/pagination"
import { prisma } from "@/lib/server/prisma"
import { NextResponse } from "next/server"

export async function GET(req: Request) {
  const session = await auth()

  if (session?.user?.role !== "ADMIN") {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const { page, pageSize, skip } = parsePaginationParams(
    new URL(req.url).searchParams,
    { pageSize: DEFAULT_ADMIN_PAGE_SIZE }
  )

  const where = {
    email: { not: null },
    role: { not: "BOT" as const },
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
      orderBy: {
        email: "asc",
      },
      skip,
      take: pageSize,
    }),
  ])

  return NextResponse.json(paginatedResponse(users, total, page, pageSize))
}
