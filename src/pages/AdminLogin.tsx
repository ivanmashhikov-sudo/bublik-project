import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LogIn, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Введите корректный email")
    .email("Введите корректный email"),
  password: z
    .string()
    .min(8, "Пароль должен быть не менее 8 символов")
    .regex(/[A-Z]/, "Пароль должен содержать заглавную букву")
    .regex(/[0-9]/, "Пароль должен содержать цифру"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function AdminLogin() {
const { signIn } = useAuth();
const navigate = useNavigate();
// [152-FZ] consent state
const [consentGiven, setConsentGiven] = useState(false);

const {
  register,
  handleSubmit,
  setError,
  formState: { errors, isSubmitting },
} = useForm<LoginFormValues>({
  resolver: zodResolver(loginSchema),
});

const onSubmit = async (data: LoginFormValues) => {
  if (!consentGiven) return;
  const { error } = await signIn(data.email, data.password);
  if (error) {
    setError("root", {
      message: "Неверный email или пароль. Проверьте данные.",
    });
  } else {
    navigate("/admin");
  }
};

return (
  <div className="min-h-screen flex items-center justify-center bg-background px-4">
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <CardTitle className="text-xl flex items-center justify-center gap-2">
          <LogIn className="w-5 h-5" />
          Вход в панель управления
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} autoComplete="off" className="space-y-4">

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="text"
              inputMode="email"
              autoComplete="off"
              {...register("email")}
              className={cn(errors.email && "border-destructive focus-visible:ring-destructive")}
            />
            {errors.email && (
              <p className="text-sm text-destructive flex items-center gap-1">
                <span>⚠️</span> {errors.email.message}
              </p>
            )}
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <Label htmlFor="password">Пароль</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              {...register("password")}
              className={cn(errors.password && "border-destructive focus-visible:ring-destructive")}
            />
            {errors.password && (
              <p className="text-sm text-destructive flex items-center gap-1">
                <span>⚠️</span> {errors.password.message}
              </p>
            )}
          </div>

          {/* Server error */}
          {errors.root && (
            <p className="text-sm text-destructive flex items-center gap-1 bg-destructive/10 rounded-md px-3 py-2">
              <span>⚠️</span> {errors.root.message}
            </p>
          )}

          {/* [152-FZ] Consent checkbox */}
          <div className="flex items-start gap-2">
            <Checkbox
              id="admin-pd-consent"
              checked={consentGiven}
              onCheckedChange={(v) => setConsentGiven(!!v)}
              className="mt-0.5"
            />
            <label
              htmlFor="admin-pd-consent"
              className="text-xs text-muted-foreground leading-snug cursor-pointer"
            >
              Я даю{" "}
              <a
                href="/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                согласие на обработку персональных данных
              </a>{" "}
              в соответствии с Федеральным законом № 152-ФЗ
            </label>
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting || !consentGiven}
          >
            {isSubmitting ? "⏳ Входим..." : "Войти"}
          </Button>
        </form>

        <Link
          to="/"
          className="flex items-center justify-center gap-1.5 mt-4 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Вернуться на сайт
        </Link>
      </CardContent>
    </Card>
  </div>
);
}