import { Cloud, Lock, Server, ShieldCheck } from 'lucide-react';

export function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <aside className="hidden flex-col justify-between bg-navy-900 p-10 text-slate-200 lg:col-span-5 lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Cloud className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-white">CloudDesk ITSM</p>
            <p className="text-xs text-slate-400">Enterprise IT Service Desk</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            Centralized IT support &amp; infrastructure operations.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Role-governed service portal for employees, support technicians, and IT administrators — engineered for MySQL reliability and AWS cloud security.
          </p>

          <div className="space-y-3 pt-2">
            {[
              { icon: ShieldCheck, text: 'Strict Role-Based Access Control (Admin, Technician, Employee)' },
              { icon: Lock, text: 'In-memory JWT sessions with rotated HttpOnly refresh tokens' },
              { icon: Server, text: 'Normalized MySQL 8 backend ready for Amazon RDS & EC2' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.text} className="flex items-start gap-3 text-sm text-slate-300">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/5 text-brand-500">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Cloud-Based IT Service Desk &amp; Infrastructure Management System · Phase 2 Foundation
        </p>
      </aside>

      <main className="flex items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
