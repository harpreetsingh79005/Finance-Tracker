import React from 'react';
import { Sidebar } from './Sidebar';
import { Outlet } from 'react-router-dom';
import { Footer } from './Footer';
import { SaveStatusBanner } from './SaveStatusBanner';
import { FloatingAiChat } from './FloatingAiChat';

export function Layout() {
  return (
    <div className="flex h-screen overflow-hidden bg-transparent relative text-foreground">
      <Sidebar className="z-10 relative" />
      <main className="flex-1 overflow-y-auto relative z-10">
        <div className="max-w-6xl mx-auto p-6 md:p-10">
          <SaveStatusBanner />
          <Outlet />
          <Footer />
        </div>
      </main>
      <FloatingAiChat />
    </div>
  );
}
