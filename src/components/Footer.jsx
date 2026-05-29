import React from 'react';
import { Mail } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full border-t border-border/50 mt-8">
      <div className="max-w-6xl mx-auto p-6 md:p-10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="text-sm text-muted-foreground">© 2026 Finance Tracker. All Rights Reserved.</div>
        <div className="text-sm text-muted-foreground">Designed, Developed & Maintained by Harpreet Singh.</div>
        <div className="flex items-center gap-4">
          <a href="https://www.linkedin.com/in/harpreet-singh-b75759335" target="_blank" rel="noreferrer" className="p-2 rounded-md hover:bg-primary/6 transition-colors">
            <svg className="w-5 h-5 text-primary" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.026-3.036-1.849-3.036-1.851 0-2.134 1.446-2.134 2.94v5.665H9.357V9h3.413v1.561h.049c.476-.9 1.637-1.849 3.369-1.849 3.605 0 4.272 2.372 4.272 5.457v6.283zM5.337 7.433a2.062 2.062 0 110-4.124 2.062 2.062 0 010 4.124zM6.924 20.452H3.75V9h3.174v11.452z" />
            </svg>
          </a>
          <a href="https://github.com/harpreetsingh79005" target="_blank" rel="noreferrer" className="p-2 rounded-md hover:bg-primary/6 transition-colors">
            <svg className="w-5 h-5 text-primary" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.438 9.8 8.205 11.387.6.113.82-.263.82-.583 0-.288-.01-1.05-.015-2.06-3.338.726-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.757-1.333-1.757-1.09-.745.083-.73.083-.73 1.205.085 1.84 1.236 1.84 1.236 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.76-1.605-2.665-.303-5.467-1.332-5.467-5.93 0-1.31.468-2.38 1.235-3.22-.124-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.3 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.29-1.552 3.296-1.23 3.296-1.23.654 1.653.243 2.873.12 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.807 5.624-5.48 5.92.43.37.823 1.102.823 2.222 0 1.606-.015 2.898-.015 3.293 0 .322.216.7.825.58C20.565 21.796 24 17.297 24 12 24 5.37 18.63 0 12 0z" />
            </svg>
          </a>
          <a href="mailto:harpreet79005@gmail.com" target="_blank" rel="noreferrer" className="p-2 rounded-md hover:bg-primary/6 transition-colors">
            <Mail className="w-5 h-5 text-primary" />
          </a>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
