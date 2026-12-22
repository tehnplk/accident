import { Marked } from "marked";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { loadManual } from "@/lib/manual";
import { thaiFont } from "@/lib/thai-font";
import styles from "./manual.module.css";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "คู่มือเขียนโปรแกรมส่งข้อมูลอุบัติเหตุ",
  description: "SQL, API และตัวอย่างโปรแกรมสำหรับส่งข้อมูลอุบัติเหตุจาก HOSxP ทุก 1 ชั่วโมง",
  alternates: { types: { "text/markdown": "/manual.md" } },
};

const HEADER_LINK =
  "rounded-lg px-4 py-2 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function renderManual() {
  const sections: { id: string; title: string }[] = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        if (depth !== 2) return `<h${depth}>${inner}</h${depth}>`;
        const id = `section-${sections.length + 1}`;
        sections.push({ id, title: text });
        return `<h2 id="${id}">${inner}</h2>`;
      },
    },
  });

  // The page header shows the h1, so the body starts after it.
  const [, title, body] = loadManual().match(/^# (.+)\r?\n([\s\S]*)$/) ?? ["", "", ""];
  const html = (marked.parse(body, { async: false }) as string)
    .replaceAll("<table>", `<div class="${styles.tableWrap}"><table>`)
    .replaceAll("</table>", "</table></div>")
    .replaceAll("<pre>", '<pre tabindex="0">');

  return { title, html, sections };
}

export default function ManualPage() {
  const { title, html, sections } = renderManual();

  return (
    <main className={`${thaiFont.className} min-h-screen bg-[#e8f0fa] text-base leading-7 text-slate-800`}>
      <header className="bg-[#0f4a96] text-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Image src="/logo.png" alt="" width={48} height={48} className="h-12 w-12 rounded-full bg-white" />
              <p className="font-semibold">สำนักงานสาธารณสุขจังหวัดพิษณุโลก</p>
            </div>
            <nav className="-mx-1 flex flex-wrap gap-1 font-semibold">
              <Link href="/" className={HEADER_LINK}>
                Dashboard
              </Link>
              <a href="/manual.md" className={HEADER_LINK}>
                ฉบับสำหรับ AI (.md)
              </a>
            </nav>
          </div>
          <h1 className="mt-5 text-balance text-2xl font-bold leading-snug sm:text-3xl">{title}</h1>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl items-start gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-8">
        <nav aria-label="สารบัญ" className="rounded-xl bg-white p-3 lg:sticky lg:top-4">
          <ul>
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block rounded-lg px-3 py-1.5 font-medium text-[#0f4a96] transition-colors hover:bg-[#e8f0fa] focus-visible:outline-2 focus-visible:outline-[#1b64be]"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Trusted: rendered from manual.md in this repo, never from user input. */}
        <article
          className={`${styles.content} min-w-0 rounded-xl bg-white px-5 py-4 sm:px-8 sm:py-6`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </main>
  );
}
