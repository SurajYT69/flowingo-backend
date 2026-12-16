import { PageHeader } from "@/components/ui/page-header";
import { btn, field } from "@/components/ui/kit";

// Plain GET form: /api/login checks the key, sets the cookie and redirects home (api/app.py).
export default function Login() {
  return (
    <div className="max-w-sm">
      <PageHeader title="Sign in" sub="Enter your dashboard key once on this device." />
      <form action="/api/login" method="get" className="flex flex-col gap-3">
        <input name="key" type="password" required autoFocus autoComplete="current-password" aria-label="Dashboard key" placeholder="Dashboard key" className={field} />
        <button type="submit" className={btn.primary}>Sign in</button>
      </form>
    </div>
  );
}
