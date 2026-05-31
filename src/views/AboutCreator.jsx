import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import { User, Mail } from 'lucide-react';

export function AboutCreator() {
  const [profileError, setProfileError] = useState(false);
  const profileSrc = `${import.meta.env.BASE_URL}assets/harpreet.jpg`;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <header className="mb-4">
        <h1 className="text-4xl font-extrabold tracking-tight">About the Creator</h1>
        <p className="text-muted-foreground mt-1">The mind behind Finance Tracker</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 bg-card/50 backdrop-blur-lg border border-primary/20 shadow-[0_8px_40px_rgba(99,102,241,0.08)]">
          <CardHeader>
            <CardTitle className="text-xl">Harpreet Singh</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <div className="flex-shrink-0">
                <div className="w-36 h-36 rounded-full overflow-hidden relative flex items-center justify-center bg-primary/10" style={{boxShadow: '0 0 18px rgba(139,92,246,0.28), 0 0 34px rgba(99,102,241,0.12)'}}>
                  {profileError ? (
                    <User className="w-16 h-16 text-primary/70" aria-hidden />
                  ) : (
                    <img
                      src={profileSrc}
                      alt="Harpreet Singh"
                      className="w-full h-full object-cover filter brightness-105 contrast-105 saturate-110"
                      onError={() => setProfileError(true)}
                    />
                  )}
                  <div style={{position:'absolute', inset:0, borderRadius:'9999px', boxShadow:'0 0 28px rgba(99,102,241,0.12) inset', pointerEvents:'none'}} />
                </div>
              </div>

              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-lg font-semibold">B.Tech CSE (Big Data Analytics) Student</div>
                    <div className="mt-2 text-sm text-muted-foreground">Developer</div>
                  </div>
                </div>

                <p className="mt-4 text-sm text-muted-foreground">
                  Passionate about Software Development, Data Analytics, AI, and creating practical applications that solve real-world problems.
                </p>

                <div className="mt-4 space-y-2 text-sm">
                  <div>📍 India</div>
                  <div>📧 <a className="text-primary hover:underline" href="mailto:harpreet79005@gmail.com">harpreet79005@gmail.com</a></div>
                </div>

                <div className="mt-6">
                  <div className="inline-block px-4 py-2 rounded-full bg-primary/10 text-primary font-medium">Always Learning. Always Building.</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <aside className="space-y-6">
          <Card className="bg-card/50 backdrop-blur-lg border border-primary/20 shadow-[0_8px_30px_rgba(139,92,246,0.06)]">
            <CardHeader>
              <CardTitle>Let's Connect</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <a className="block p-3 rounded-lg border border-white/5 hover:scale-105 transition-transform bg-gradient-to-br from-primary/6 to-transparent" href="https://www.linkedin.com/in/harpreet-singh-b75759335" target="_blank" rel="noreferrer">
                  <div className="flex items-center gap-3">
                    <svg className="w-5 h-5 text-primary" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.026-3.036-1.849-3.036-1.851 0-2.134 1.446-2.134 2.94v5.665H9.357V9h3.413v1.561h.049c.476-.9 1.637-1.849 3.369-1.849 3.605 0 4.272 2.372 4.272 5.457v6.283zM5.337 7.433a2.062 2.062 0 110-4.124 2.062 2.062 0 010 4.124zM6.924 20.452H3.75V9h3.174v11.452z" />
                    </svg>
                    <div>
                      <div className="font-medium">LinkedIn</div>
                      <div className="text-sm text-muted-foreground">Connect with me professionally</div>
                    </div>
                  </div>
                </a>

                <a className="block p-3 rounded-lg border border-white/5 hover:scale-105 transition-transform bg-gradient-to-br from-primary/6 to-transparent" href="https://github.com/harpreetsingh79005" target="_blank" rel="noreferrer">
                  <div className="flex items-center gap-3">
                    <svg className="w-5 h-5 text-primary" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.438 9.8 8.205 11.387.6.113.82-.263.82-.583 0-.288-.01-1.05-.015-2.06-3.338.726-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.757-1.333-1.757-1.09-.745.083-.73.083-.73 1.205.085 1.84 1.236 1.84 1.236 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.76-1.605-2.665-.303-5.467-1.332-5.467-5.93 0-1.31.468-2.38 1.235-3.22-.124-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.3 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.29-1.552 3.296-1.23 3.296-1.23.654 1.653.243 2.873.12 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.807 5.624-5.48 5.92.43.37.823 1.102.823 2.222 0 1.606-.015 2.898-.015 3.293 0 .322.216.7.825.58C20.565 21.796 24 17.297 24 12 24 5.37 18.63 0 12 0z" />
                    </svg>
                    <div>
                      <div className="font-medium">GitHub</div>
                      <div className="text-sm text-muted-foreground">Explore my projects and code</div>
                    </div>
                  </div>
                </a>

                <a className="block p-3 rounded-lg border border-white/5 hover:scale-105 transition-transform bg-gradient-to-br from-primary/6 to-transparent" href="mailto:harpreet79005@gmail.com" target="_blank" rel="noreferrer">
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-primary" />
                    <div>
                      <div className="font-medium">Email</div>
                      <div className="text-sm text-muted-foreground">Drop me an email</div>
                    </div>
                  </div>
                </a>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/40 backdrop-blur-lg border border-primary/10">
            <CardHeader>
              <CardTitle>Why Finance Tracker Was Built</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Finance Tracker was created to help individuals gain complete visibility and control over their financial life.
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>• Track income and expenses effortlessly</li>
                <li>• Understand spending habits through analytics</li>
                <li>• Monitor monthly financial performance</li>
                <li>• Manage multiple assets and wallets</li>
                <li>• Build better financial discipline</li>
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="md:col-span-3 space-y-4">
          <Card className="bg-card/40 backdrop-blur-lg border border-primary/10">
            <CardHeader>
              <CardTitle>Feature Highlights</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-gradient-to-br from-card/40 to-slate-900/20 border border-white/5">
                  <div className="text-xl">📊 Insights</div>
                  <div className="text-sm text-muted-foreground mt-2">See your financial overview in real time</div>
                </div>
                <div className="p-4 rounded-lg bg-gradient-to-br from-card/40 to-slate-900/20 border border-white/5">
                  <div className="text-xl">🎯 Clarity</div>
                  <div className="text-sm text-muted-foreground mt-2">Understand exactly where your money goes</div>
                </div>
                <div className="p-4 rounded-lg bg-gradient-to-br from-card/40 to-slate-900/20 border border-white/5">
                  <div className="text-xl">📈 Growth</div>
                  <div className="text-sm text-muted-foreground mt-2">Build stronger saving habits and financial discipline</div>
                </div>
                <div className="p-4 rounded-lg bg-gradient-to-br from-card/40 to-slate-900/20 border border-white/5">
                  <div className="text-xl">💜 Purpose</div>
                  <div className="text-sm text-muted-foreground mt-2">Built for people who want control over their finances</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/40 backdrop-blur-lg border border-primary/10">
            <CardHeader>
              <CardTitle>Built With</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                <div className="px-3 py-2 rounded-md bg-slate-800/40">React</div>
                <div className="px-3 py-2 rounded-md bg-slate-800/40">Vite</div>
                <div className="px-3 py-2 rounded-md bg-slate-800/40">Node.js</div>
                <div className="px-3 py-2 rounded-md bg-slate-800/40">Express.js</div>
                <div className="px-3 py-2 rounded-md bg-slate-800/40">MySQL</div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    
      <div className="pt-8">
        <div className="text-center text-sm text-muted-foreground">© {new Date().getFullYear()} Finance Tracker. All Rights Reserved.</div>
      </div>
    </div>
  );
}

export default AboutCreator;
