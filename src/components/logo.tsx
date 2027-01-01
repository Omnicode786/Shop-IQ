import Link from "next/link";
import Image from "next/image";

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean } = {}) {
  return (
    <Link href={href} className="inline-flex min-w-0 items-center" aria-label="ShopIQ home">
      <span className={compact ? "shopiq-logo-glass inline-flex h-10 w-[127px] items-center justify-center rounded-xl px-2 py-1.5" : "shopiq-logo-glass flex h-12 w-[170px] shrink-0 items-center justify-center rounded-2xl px-3 py-2 sm:h-14 sm:w-[210px]"}>
        <Image
          src="/logo.png"
          alt="ShopIQ"
          width={1086}
          height={304}
          sizes={compact ? "127px" : "210px"}
          priority
          className="h-full w-full object-contain"
        />
      </span>
    </Link>
  );
}
