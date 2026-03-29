import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Shield, UserPlus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface AdminUser {
  id: string;
  email: string;
  created_at: string;
}

export default function AdminUsers() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: admins = [], isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      const res = await supabase.functions.invoke("manage-admin", {
        body: { action: "list" },
      });
      if (res.error) throw res.error;
      return (res.data?.admins || []) as AdminUser[];
    },
  });

  const handleCreate = async () => {
    if (!email.trim() || !password.trim()) return;
    if (password.length < 6) {
      toast.error("Пароль должен быть не менее 6 символов");
      return;
    }
    setSubmitting(true);
    try {
      const res = await supabase.functions.invoke("manage-admin", {
        body: { action: "create", email, password },
      });
      if (res.error || res.data?.error) {
        toast.error(res.data?.error || res.error?.message || "Ошибка");
        return;
      }
      toast.success("Администратор создан");
      setDialogOpen(false);
      setEmail("");
      setPassword("");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (userId: string, adminEmail: string) => {
    if (!confirm(`Удалить администратора ${adminEmail}?`)) return;
    const res = await supabase.functions.invoke("manage-admin", {
      body: { action: "delete", user_id: userId },
    });
    if (res.error || res.data?.error) {
      toast.error(res.data?.error || res.error?.message || "Ошибка");
      return;
    }
    toast.success("Администратор удалён");
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Администраторы
          </CardTitle>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" onClick={() => { setEmail(""); setPassword(""); }}>
                <UserPlus className="w-4 h-4 mr-1" /> Добавить
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Новый администратор</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                  />
                </div>
                <div>
                  <Label>Пароль</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Минимум 6 символов"
                  />
                </div>
                <Button onClick={handleCreate} disabled={submitting} className="w-full">
                  {submitting ? "Создание..." : "Создать администратора"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="space-y-2">
          {admins.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Нет администраторов</p>
          )}
          {admins.map((admin) => (
            <div
              key={admin.id}
              className="flex items-center justify-between py-3 px-4 rounded-lg bg-muted"
            >
              <div>
                <p className="font-medium text-sm">{admin.email}</p>
                <p className="text-xs text-muted-foreground">
                  Создан: {new Date(admin.created_at).toLocaleDateString("ru-RU")}
                </p>
              </div>
              {admin.id !== user?.id && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(admin.id, admin.email)}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
