"use client";

import { useState, useTransition } from "react";
import { Megaphone, Plus } from "lucide-react";
import { toast } from "sonner";
import { createTeacherAnnouncementAction } from "@/services/teacher-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";

export function TeacherAnnouncementsClient({
  classrooms,
  announcements,
}: {
  classrooms: { id: string; name: string }[];
  announcements: {
    id: string;
    title: string;
    content: string;
    classroomName: string | null;
    priority: string;
    createdAt: string;
  }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id ?? "");
  const [priority, setPriority] = useState<"NORMAL" | "IMPORTANT" | "URGENT">(
    "NORMAL"
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createTeacherAnnouncementAction({
        title,
        content,
        classroomId,
        priority,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal mengirim catatan kelas");
        return;
      }
      setTitle("");
      setContent("");
      toast.success("Catatan kelas dikirim ke siswa");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Catatan &amp; Pengumuman Kelas
        </h1>
        <p className="text-sm text-muted-foreground">
          Bagikan perubahan deadline, info kuis, atau instruksi tambahan ke
          kelas yang Anda ajar.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kirim Catatan Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Judul</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Perubahan Jadwal Kuis SQL"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Kelas Tujuan</Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih kelas" />
                  </SelectTrigger>
                  <SelectContent>
                    {classrooms.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Isi Catatan</Label>
              <Textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
              />
            </div>

            <div className="flex items-center justify-between">
              <Select
                value={priority}
                onValueChange={(v) =>
                  setPriority(v as "NORMAL" | "IMPORTANT" | "URGENT")
                }
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NORMAL">Normal</SelectItem>
                  <SelectItem value="IMPORTANT">Important</SelectItem>
                  <SelectItem value="URGENT">Urgent</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit" disabled={isPending || !classroomId}>
                <Plus className="mr-1.5 h-4 w-4" />
                Kirim ke Kelas
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {announcements.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Megaphone className="mx-auto mb-2 h-5 w-5" />
            Belum ada pengumuman kelas dikirim.
          </div>
        ) : (
          announcements.map((a) => (
            <div key={a.id} className="p-4 space-y-1">
              <div className="flex items-center gap-2">
                <StatusBadge value={a.priority} />
                <span className="font-semibold text-sm">{a.title}</span>
                {a.classroomName ? (
                  <span className="text-xs text-primary">
                    ({a.classroomName})
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">{a.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
