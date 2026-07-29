import { prisma } from "@/lib/server/prisma";


export async function getForAuth(user_identification:string) {
    const normalizedEmail = user_identification?.trim().toLowerCase();
    const user= await prisma.user.findUnique({
        where: {
            email:normalizedEmail
        },
        select: {
        id: true,
        email: true,
        password: true,
        name:true,
        role:true
        }
    });
    return user
}