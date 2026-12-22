import { randomUUID } from 'node:crypto';
import bcrypt from '/opt/curve-bootstrap/node_modules/bcryptjs/index.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

const username = process.env.CURVE_UMAMI_USERNAME;
const password = process.env.CURVE_UMAMI_PASSWORD;
if (!username || !password || password.length < 32) {
  throw new Error('Server-only Umami bootstrap credentials are required.');
}
const prisma = new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
try {
  const collector = await prisma.user.findUnique({where:{username}});
  if (collector) {
    if (collector.role !== 'admin' || !await bcrypt.compare(password,collector.password)) {
      throw new Error('Existing Umami collector credentials differ. Refusing to overwrite.');
    }
  } else {
    const admin = await prisma.user.findUnique({where:{username:'admin'}});
    const secured = {username,password:await bcrypt.hash(password,12)};
    if (admin) {
      if (admin.role !== 'admin' || !await bcrypt.compare('umami',admin.password)) {
        throw new Error('Existing administrator is not the default account. Refusing to overwrite.');
      }
      await prisma.user.update({where:{id:admin.id},data:secured});
    } else {
      await prisma.user.create({data:{id:randomUUID(),role:'admin',...secured}});
    }
  }
  console.log('Umami administrator secured before accepting requests.');
} finally {
  await prisma.$disconnect();
}
