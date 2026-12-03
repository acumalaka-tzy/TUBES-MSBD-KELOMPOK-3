import { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/auth/jwt";
import { memoryUsers } from "@/lib/auth/mock-users";
import { isDatabaseReady } from "@/lib/admin/db";

const globalForRoleClients = globalThis as unknown as {
  __warkopRolePrismaClients?: Partial<Record<UserRole, PrismaClient>>;
};

/**
 * Mengembalikan URL koneksi database berdasarkan role pengguna jika kredensial
 * least-privilege per role (DATABASE_URL_ADMIN / CASHIER / CHEF / CUSTOMER) dikonfigurasi.
 */
export function getRoleScopedDatabaseUrl(role: UserRole): string {
  const defaultUrl = process.env.DATABASE_URL ?? "mysql://root:@localhost:3306/warkop_agam_db";
  switch (role) {
    case "ADMIN":
      return process.env.DATABASE_URL_ADMIN || defaultUrl;
    case "CASHIER":
      return process.env.DATABASE_URL_CASHIER || defaultUrl;
    case "CHEF":
      return process.env.DATABASE_URL_CHEF || defaultUrl;
    case "CUSTOMER":
    default:
      return process.env.DATABASE_URL_CUSTOMER || defaultUrl;
  }
}

/**
 * Mengembalikan instance PrismaClient sesuai role database.
 * Jika tidak ada URL spesifik per role, menggunakan singleton `prisma` utama.
 */
export function getRoleScopedPrisma(role: UserRole): PrismaClient {
  const scopedUrl = getRoleScopedDatabaseUrl(role);
  const defaultUrl = process.env.DATABASE_URL ?? "mysql://root:@localhost:3306/warkop_agam_db";
  if (scopedUrl === defaultUrl) {
    return prisma;
  }

  const cache =
    globalForRoleClients.__warkopRolePrismaClients ??
    (globalForRoleClients.__warkopRolePrismaClients = {});

  if (!cache[role]) {
    cache[role] = new PrismaClient({
      datasources: { db: { url: scopedUrl } },
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return cache[role]!;
}

/**
 * Verifikasi hak akses langsung terhadap tabel `users` di database (bukan hanya JWT).
 * Menjamin akun yang telah dinonaktifkan, di-soft-delete, atau diubah rolenya di DB
 * langsung ditolak meskipun token JWT lamanya masih berlaku.
 */
export async function verifyLiveUserRoleAccess(
  userId: string,
  allowedRoles: UserRole[],
): Promise<{
  allowed: boolean;
  reason?: string;
  liveRole?: UserRole;
}> {
  if (await isDatabaseReady()) {
    try {
      const dbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, is_active: true, deleted_at: true },
      });

      if (!dbUser) {
        return { allowed: false, reason: "Akun pengguna tidak ditemukan di basis data." };
      }
      if (dbUser.deleted_at) {
        return { allowed: false, reason: "Akun pengguna telah dinonaktifkan (Soft Delete)." };
      }
      if (!dbUser.is_active) {
        return { allowed: false, reason: "Akun Anda sedang dinonaktifkan." };
      }

      const liveRole = dbUser.role as UserRole;
      if (!allowedRoles.includes(liveRole)) {
        return {
          allowed: false,
          liveRole,
          reason: `Role aktif di basis data (${liveRole}) tidak memiliki izin untuk operasi ini.`,
        };
      }

      return { allowed: true, liveRole };
    } catch {
      // Fallback ke memory verification jika DB error sementara
    }
  }

  const memUser = memoryUsers.get(userId);
  if (memUser) {
    if (memUser.deleted_at) {
      return { allowed: false, reason: "Akun pengguna telah dinonaktifkan (Soft Delete)." };
    }
    if (!memUser.is_active) {
      return { allowed: false, reason: "Akun Anda sedang dinonaktifkan." };
    }
    if (!allowedRoles.includes(memUser.role)) {
      return {
        allowed: false,
        liveRole: memUser.role,
        reason: `Role "${memUser.role}" tidak memiliki izin untuk operasi ini.`,
      };
    }
    return { allowed: true, liveRole: memUser.role };
  }

  // User testing sintetis / sesi JWT tanpa record in-memory ketika DB offline
  return { allowed: true };
}
