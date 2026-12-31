import Link from "next/link";
import { Button } from "~/components/ui/button";
import { Moss } from "~/components/ui/orion/mascots";

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
      <Moss className="w-44 cursor-pointer" />
      <h1 className="text-2xl font-semibold tracking-tight">This page isn’t here</h1>
      <p className="max-w-[40ch] text-muted-foreground">
        The link may be old, or the address may have a typo in it.
      </p>
      <Button asChild>
        <Link href="/">Go to the home page</Link>
      </Button>
    </div>
  );
}
