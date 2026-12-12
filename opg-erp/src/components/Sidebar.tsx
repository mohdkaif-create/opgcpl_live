"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import type { NavGroup, NavItem } from "@/lib/nav";
import { ICONS, ChevronRight } from "./icons";

type Link_ = { href: string; label: string };
type Section = { title?: string; links: Link_[] };

/** Turn the flat item list (section markers + links) into nested sections. */
function toSections(items: NavItem[]): Section[] {
  const out: Section[] = [];
  let cur: Section = { links: [] };
  for (const it of items) {
    if ("section" in it) { if (cur.links.length) out.push(cur); cur = { title: it.section, links: [] }; }
    else cur.links.push({ href: it.href, label: it.label });
  }
  if (cur.links.length) out.push(cur);
  return out;
}

export default function Sidebar({ nav }: { nav: NavGroup[] }) {
  const path = usePathname();
  const match = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const hrefs = nav.flatMap((g) => [g.href, ...(g.items ?? []).map((it) => ("href" in it ? it.href : undefined))]).filter((h): h is string => !!h);
  const best = hrefs.filter(match).sort((a, b) => b.length - a.length)[0];
  const isActive = (href: string) => href === best;
  const owner = nav.findIndex((g) => g.items?.some((i) => "href" in i && isActive(i.href)));
  const [open, setOpen] = useState<Set<number>>(new Set(owner >= 0 ? [owner] : []));
  // Collapsed sub-sections ("Data Entry" / "Data View"), keyed "<group index>:<section index>".
  const [shut, setShut] = useState<Set<string>>(new Set());
  const toggleSec = (k: string) => setShut((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  // Keep whatever the user opened and make sure the section they are in is open too.
  useEffect(() => { if (owner >= 0) setOpen((s) => (s.has(owner) ? s : new Set([...s, owner]))); }, [owner]);

  // On a phone the menu is a drawer over the page, so it starts shut — otherwise 272px of
  // a 360px screen is menu. The Topbar button toggles the same class.
  const phone = () => typeof window !== "undefined" && window.innerWidth <= 860;
  useEffect(() => { if (phone()) document.getElementById("sidebar")?.classList.add("collapsed"); }, []);
  // Tapping a link on a phone should take you to the page, not leave the drawer covering it.
  const closeOnPhone = (e: MouseEvent) => {
    if (phone() && (e.target as HTMLElement).closest("a")) document.getElementById("sidebar")?.classList.add("collapsed");
  };

  return (
    <aside className="sidebar" id="sidebar">
      <div className="logo"><span className="mk">OP</span><div><b>OPG Working Panel</b><small>Project Work &amp; Data Control</small></div></div>
      <nav className="nav" aria-label="Main menu" onClick={closeOnPhone}>
        <div className="mm">Main menu</div>
        {nav.map((g, i) => {
          const Icon = ICONS[g.icon];
          if (g.href) return <Link key={g.label} href={g.href} className={`nv ${isActive(g.href) ? "active" : ""}`}><Icon size={18} /><span>{g.label}</span></Link>;
          const isOpen = open.has(i);
          const here = (g.items ?? []).some((it) => "href" in it && isActive(it.href));
          return (
            <div key={g.label} className={`grp ${isOpen ? "open" : ""} ${here ? "here" : ""}`}>
              <button className="nv" aria-expanded={isOpen} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
                <Icon size={18} /><span>{g.label}</span><ChevronRight className="chev" size={14} />
              </button>
              <div className="grp-b">
                {toSections(g.items ?? []).map((sec, k) => {
                  const key = `${i}:${k}`;
                  // A section holding the current page stays open whatever the user last did.
                  const secHere = sec.links.some((l) => isActive(l.href));
                  const secOpen = secHere || !shut.has(key);
                  return (
                    <div className={`nsec ${secOpen ? "open" : ""}`} key={k}>
                      {sec.title && (
                        <button type="button" className="nsec-h" aria-expanded={secOpen} onClick={() => toggleSec(key)}>
                          <span>{sec.title}</span><ChevronRight className="chev" size={11} />
                        </button>
                      )}
                      {(secOpen || !sec.title) && sec.links.map((it) => (
                        <Link key={it.href} href={it.href} className={isActive(it.href) ? "active" : ""}>{it.label}</Link>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="side-foot">O.P. Gupta Constructions Pvt. Ltd.<span>ERP v1.0</span></div>
    </aside>
  );
}
