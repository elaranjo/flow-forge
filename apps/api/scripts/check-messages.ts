import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

console.log('DATABASE_URL:', process.env.DATABASE_URL ? 'Loaded' : 'Missing');

async function main() {
    const prisma = new PrismaClient();
    const TENANT_ID = 'cmkcvwn8r0000k2xngcdj9gjm';

    try {
        console.log(`Checking messages for tenant: ${TENANT_ID}`);

        // Find the conversation for the simulation phone number
        const conversation = await prisma.conversation.findFirst({
            where: {
                tenantId: TENANT_ID,
                customerNumber: 'whatsapp:+14155238886', // The sender in our simulation
            },
            include: {
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 5,
                },
            },
        });

        if (!conversation) {
            console.log('No conversation found for this number.');

            const anyConv = await prisma.conversation.findFirst({ where: { tenantId: TENANT_ID } });
            if (anyConv) {
                console.log('Conversations exist for this tenant but not for the simulation number.');
            } else {
                console.log('No conversations found for this tenant at all.');
            }
        } else {
            console.log('Conversation found:', conversation.id);
            console.log('Recent Messages:');
            conversation.messages.forEach((msg) => {
                console.log(`[${msg.createdAt.toISOString()}] ${msg.sender}: ${msg.content}`);
            });
        }

    } catch (error) {
        console.error('Error querying database:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((e) => {
    console.error('Unhandled error:', e);
    process.exit(1);
});
