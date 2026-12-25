import Link from "next/link";
import { btn, Empty } from "@/components/ui/kit";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <Empty title="This page does not exist" action={<Link href="/" className={btn.primary}>Go to Home</Link>}>The address may be old or mistyped</Empty>;
}
