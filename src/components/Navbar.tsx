'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUserRole } from '@/context/RoleContext';
import {
  QrCode,
  ShieldCheck,
  UserCheck,
  BarChart3,
  Menu,
  X,
  Sparkles,
  ShoppingBag,
  Award,
  BookOpenCheck,
  Smartphone,
  LogIn,
  LogOut,
  ChevronDown
} from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { role, activeArtisan, currentUser, logout } = useUserRole();

  // 4 Primary Consumer & Buyer Navigation Pillars (Clean & Focused)
  const primaryNavLinks = [
    { href: '/products', label: 'Craft Catalog', icon: ShoppingBag, badge: 'GI Handlooms' },
    { href: '/authenticity-guide', label: 'Authenticity Guide', icon: BookOpenCheck, badge: 'Field Tests' },
    { href: '/artisans', label: 'Master Artisans', icon: Award, badge: 'Chhipa Lineage' },
    { href: '/scan', label: 'Scan & Verify', icon: QrCode, highlight: true },
  ];

  // Secondary Institutional & Maker Links
  const secondaryPortals = [
    { href: '/artisan', label: 'Artisan Studio', icon: UserCheck, desc: 'Workshop Lot Management' },
    { href: '/admin', label: 'Verifier Desk', icon: ShieldCheck, desc: 'Consignment Audit Desk' },
    { href: '/research', label: 'Craft Intelligence', icon: BarChart3, desc: '40-Fabric Physical Test Data' },
    { href: '/download', label: 'Mobile App', icon: Smartphone, desc: 'Android APK & iPhone PWA' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-amber-900/10 shadow-xs max-w-full overflow-hidden">
      {/* Top Banner: Concise Cluster GI Integrity Notice */}
      <div className="bg-gradient-to-r from-amber-950 via-amber-900 to-stone-900 text-amber-50 text-xs py-1.5 px-3 sm:px-4 font-medium tracking-wide">
        <div className="flex items-center justify-between max-w-7xl mx-auto w-full gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate text-[11px] sm:text-xs">
              <strong>Official GI Registry:</strong> Bagru (GI-183) &amp; Sanganer (GI-147) Handloom Verification
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <span className="bg-amber-800/80 text-amber-200 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-700/50">
              GI Act 1999
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2 sm:gap-4">

          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2 sm:gap-3 group shrink min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-amber-800 via-amber-900 to-stone-950 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform border border-amber-500/30 shrink-0">
              <span className="font-serif text-amber-300 font-extrabold text-base sm:text-lg tracking-wider">CT</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className="font-serif font-black text-base sm:text-lg text-stone-900 tracking-tight">CRAFTTRUE</span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-amber-800 px-1.5 py-0.5 bg-amber-100 rounded border border-amber-200 shrink-0">
                  INDIA
                </span>
              </div>
              <p className="text-[10px] text-stone-500 font-medium tracking-tight -mt-0.5 truncate hidden sm:block">
                Rajasthan Handloom &amp; GI Traceability
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Links (4 Focused Primary Links) */}
          <nav className="hidden lg:flex items-center gap-1">
            {primaryNavLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
              
              if (link.highlight) {
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all bg-amber-800 hover:bg-amber-900 text-white shadow-sm ml-1"
                  >
                    <Icon className="w-3.5 h-3.5 text-amber-200" />
                    <span>{link.label}</span>
                  </Link>
                );
              }

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-amber-100 text-amber-950 font-bold shadow-2xs border border-amber-200'
                      : 'text-stone-700 hover:text-amber-900 hover:bg-amber-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-800' : 'text-stone-500'}`} />
                  <span>{link.label}</span>
                  {link.badge && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full font-medium bg-stone-200 text-stone-700">
                      {link.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Area: Maker Portals & Auth */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <Link
              href="/artisan"
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-stone-600 hover:text-amber-950 hover:bg-amber-50 transition border border-transparent hover:border-amber-200"
            >
              <UserCheck className="w-3.5 h-3.5 text-amber-800" />
              <span>Artisan Portal</span>
            </Link>

            <Link
              href="/download"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-stone-600 hover:text-amber-950 hover:bg-amber-50 transition"
              title="Get Mobile App"
            >
              <Smartphone className="w-3.5 h-3.5 text-stone-500" />
              <span>App</span>
            </Link>

            {/* Auth State Button */}
            {currentUser?.isLoggedIn ? (
              <div className="flex items-center gap-2 pl-2 border-l border-stone-200">
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                  <div className="w-5 h-5 rounded-full bg-amber-800 text-amber-100 flex items-center justify-center text-[10px] font-bold">
                    {currentUser.fullName.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-semibold text-stone-900 max-w-[100px] truncate text-xs">
                    {currentUser.fullName}
                  </span>
                </div>
                <button
                  onClick={() => logout()}
                  title="Sign Out"
                  className="p-1.5 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50 transition"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-300 text-xs font-bold transition shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>

          {/* Mobile Viewport Actions: App Pill, Scan CTA & Menu Toggle */}
          <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/download"
              className="bg-stone-100 text-stone-800 px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border border-stone-200 shadow-2xs transition"
              title="Get Mobile App"
            >
              <Smartphone className="w-3.5 h-3.5 text-stone-600 shrink-0" />
              <span className="text-xs">App</span>
            </Link>

            <Link
              href="/scan"
              className="bg-amber-800 hover:bg-amber-900 active:scale-95 text-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
              title="Scan Tag"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan</span>
            </Link>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl text-stone-800 hover:bg-amber-50 active:scale-95 transition border border-stone-200 bg-stone-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5 text-amber-900" /> : <Menu className="w-5 h-5 text-stone-800" />}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-stone-200 px-4 pt-3 pb-6 space-y-4 shadow-lg animate-in fade-in duration-200">
          {/* Primary Buyer Nav */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 px-3 py-1">
              Main Navigation
            </div>
            {primaryNavLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-amber-100 text-amber-950 font-bold'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-amber-800" />
                    <span>{link.label}</span>
                  </div>
                  {link.badge && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-medium">
                      {link.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Secondary Portals (Artisans & Verifiers) */}
          <div className="pt-2 border-t border-stone-100 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 px-3 py-1">
              Institutional &amp; Artisan Portals
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {secondaryPortals.map((portal) => {
                const Icon = portal.icon;
                return (
                  <Link
                    key={portal.href}
                    href={portal.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 hover:bg-amber-50 transition space-y-1"
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs text-stone-900">
                      <Icon className="w-3.5 h-3.5 text-amber-800" />
                      <span>{portal.label}</span>
                    </div>
                    <p className="text-[11px] text-stone-500 leading-tight">{portal.desc}</p>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Account Status / Sign In */}
          <div className="pt-2 border-t border-stone-100">
            {currentUser?.isLoggedIn ? (
              <div className="flex items-center justify-between bg-amber-50 p-3 rounded-xl border border-amber-200">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-amber-800 text-amber-100 flex items-center justify-center font-bold text-xs">
                    {currentUser.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-stone-900">{currentUser.fullName}</div>
                    <div className="text-[11px] text-amber-800 font-medium">Verified Account</div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 font-semibold text-xs flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5 text-stone-500" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full py-3 bg-stone-900 hover:bg-stone-800 text-amber-300 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xs"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In to Account / Demo OTP</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
