import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  RoomsManager,
  type SchoolRoomItem,
} from "@/components/admin/rooms-manager";

export default async function AdminRoomsPage() {
  await requireSuperAdmin();

  const rooms = await prisma.schoolRoom.findMany({
    orderBy: [{ floor: "asc" }, { code: "asc" }],
  });

  const rows: SchoolRoomItem[] = rooms.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    floor: r.floor,
    capacity: r.capacity,
    roomType: r.roomType,
    status: r.status,
    description: r.description,
  }));

  return <RoomsManager rooms={rows} />;
}
