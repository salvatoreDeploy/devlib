"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmailInUseError,
  login,
  registerAccount,
  RegisterError,
  type LoginTokens,
  type RegisterInput,
} from "../../lib/api/auth";
import { saveTokens } from "../../lib/auth-storage";

const registerFormSchema = z
  .object({
    email: z.string().email("E-mail inválido"),
    password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerFormSchema>;

const FEATURES = [
  "Projetos com stack e bibliotecas usadas",
  "Status de versões desatualizadas e depreciadas",
  "Notas técnicas para decisões de arquitetura",
];

// null = conta criada, mas a entrada falhou. Não pode virar erro da mutation:
// reenviar o formulário responderia "e-mail já em uso" pra quem acabou de se cadastrar.
async function registerAndLogin(
  input: RegisterInput,
): Promise<LoginTokens | null> {
  await registerAccount(input);
  try {
    return await login(input);
  } catch {
    return null;
  }
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-7 items-center justify-center rounded-[7px] border-[1.5px] border-primary text-[13px] font-bold text-primary">
        D
      </div>
      <span className="text-[15px] font-medium text-foreground">
        devlib.dev
      </span>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
  });

  const mutation = useMutation({
    mutationFn: registerAndLogin,
    onSuccess: (tokens) => {
      if (tokens) {
        saveTokens(tokens);
        router.push("/projects");
      }
    },
    onError: (error) => {
      if (error instanceof EmailInUseError) {
        setError(
          "email",
          { message: "Este e-mail já está em uso" },
          { shouldFocus: true },
        );
      }
    },
  });

  const createdWithoutSession = mutation.isSuccess && mutation.data === null;

  return (
    <main className="flex min-h-screen bg-background">
      <aside className="hidden shrink-0 flex-col border-r border-border bg-surface-subtle p-14 lg:flex lg:w-[420px] xl:w-[520px]">
        <Brand />

        <div className="my-auto flex flex-col gap-[18px] py-10">
          <span className="font-mono text-[11px] font-semibold text-primary">
            CATÁLOGO DE BIBLIOTECAS
          </span>
          <p className="text-[32px] leading-[1.18] font-bold text-foreground">
            Comece criando seu catálogo por projeto.
          </p>
          <p className="text-[15px] leading-[1.7] text-muted-foreground">
            Mapeie bibliotecas, versões, categorias, documentação e a razão de
            cada escolha antes que o conhecimento fique espalhado pelo time.
          </p>
          <ul className="flex flex-col gap-3">
            {FEATURES.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2.5 text-[13.5px] text-secondary-foreground"
              >
                <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-brand-bg text-primary">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                {feature}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-5 py-10">
        <div className="w-full max-w-[520px] lg:hidden">
          <Brand />
        </div>

        <div className="flex w-full max-w-[520px] flex-col gap-[22px] rounded-[11px] border border-border bg-card p-[22px]">
          <div className="flex flex-col gap-[7px]">
            <h1 className="text-[26px] leading-tight font-bold text-foreground">
              Criar conta
            </h1>
            {!createdWithoutSession && (
              <p className="text-[13.5px] leading-[1.6] text-text-faint">
                Crie seu acesso para começar a catalogar bibliotecas.
              </p>
            )}
          </div>

          {createdWithoutSession ? (
            <div className="flex flex-col gap-3 text-[13px]">
              <p role="status" className="text-secondary-foreground">
                Conta criada. Entre com seu e-mail e senha.
              </p>
              <Link href="/login" className="w-fit text-primary">
                entrar
              </Link>
            </div>
          ) : (
            <form
              className="flex flex-col gap-3.5"
              noValidate
              onSubmit={handleSubmit(({ email, password }) =>
                mutation.mutate({ email, password }),
              )}
            >
              <div className="flex flex-col gap-[7px]">
                <Label
                  htmlFor="email"
                  className="text-[12.5px] font-medium text-secondary-foreground"
                >
                  E-mail
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="ana@devlib.dev"
                  aria-invalid={errors.email ? true : undefined}
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3.5 sm:flex-row sm:gap-3">
                <div className="flex flex-1 flex-col gap-[7px]">
                  <Label
                    htmlFor="password"
                    className="text-[12.5px] font-medium text-secondary-foreground"
                  >
                    Senha
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="mínimo 8 caracteres"
                    aria-invalid={errors.password ? true : undefined}
                    {...register("password")}
                  />
                  {errors.password && (
                    <p className="text-xs text-destructive">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-[7px]">
                  <Label
                    htmlFor="confirmPassword"
                    className="text-[12.5px] font-medium text-secondary-foreground"
                  >
                    Confirmar senha
                  </Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="repita a senha"
                    aria-invalid={errors.confirmPassword ? true : undefined}
                    {...register("confirmPassword")}
                  />
                  {errors.confirmPassword && (
                    <p className="text-xs text-destructive">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>
              </div>

              {mutation.isError &&
                !(mutation.error instanceof EmailInUseError) && (
                  <p className="text-xs text-destructive">
                    {mutation.error instanceof RegisterError
                      ? mutation.error.message
                      : "Não foi possível criar a conta. Tente novamente."}
                  </p>
                )}

              <div className="mt-2 flex items-center justify-between">
                <span className="text-[13px] text-text-faint">
                  já tem conta?{" "}
                  <Link href="/login" className="text-primary">
                    entrar
                  </Link>
                </span>
                <Button
                  type="submit"
                  disabled={mutation.isPending || mutation.isSuccess}
                >
                  <Check />
                  {mutation.isPending ? "criando..." : "Criar conta"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
