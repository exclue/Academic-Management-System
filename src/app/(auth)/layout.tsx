import { redirect } from "next/navigation";
import { getCurrentSession, getHomePathForRole } from "@/lib/session";
import { Logo } from "@/components/shared/logo";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  try {
    const session = await getCurrentSession();
    if (session?.user && !session.user.mustChangePassword) {
      redirect(getHomePathForRole(session.user.role));
    }
  } catch {
    // Render auth page if DB isn't active yet
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo href="/" subtitle="School Academic Management System" />
        </div>
        {children}
      </div>
    </div>
  );
}
