import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixNotificationUrls() {
  console.log('🔧 Fixing notification URLs...');
  
  try {
    // Update all booking notifications to just /bookings (no query params)
    const result = await prisma.$executeRaw`
      UPDATE "Notification"
      SET "actionUrl" = '/bookings'
      WHERE "actionUrl" LIKE '/calendar%'
         OR "actionUrl" LIKE '/bookings?%'
    `;
    
    console.log(`✅ Updated ${result} notification(s)`);
    console.log('✨ Done!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

fixNotificationUrls();
