import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen px-4">
      <Image
        src="/icons8-stocks-96.png"
        alt="1701 Investment Club"
        width={96}
        height={96}
        className="mb-6"
      />
      <h1 className="text-4xl font-bold mb-2">404</h1>
      <p className="text-gray-500 mb-6">This page doesn't exist.</p>
      <Link
        href="/"
        className="px-5 py-2 bg-foreground text-background rounded-md text-sm font-medium hover:opacity-90 transition-opacity"
      >
        Back to files
      </Link>
    </div>
  );
}
