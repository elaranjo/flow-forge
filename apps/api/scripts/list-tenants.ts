import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const tenants = await prisma.tenant.findMany({
        select: {
            id: true,
            name: true,
            slug: true,
        },
    });

    console.log('--- Tenants ---');
    if (tenants.length === 0) {
        console.log('No tenants found.');
    } else {
        tenants.forEach((t) => {
            console.log(`ID: ${t.id} | Name: ${t.name} | Slug: ${t.slug}`);
        });
    }
    console.log('---------------');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
