"use client"

import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar"
import { IconDashboard, IconSettings, IconLogout } from "@tabler/icons-react"
import { useState } from "react"
import { useClerk } from "@clerk/nextjs"

const links = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: <IconDashboard className="text-neutral-700 dark:text-neutral-200 h-5 w-5 flex-shrink-0" />
  },
  {
    label: "Settings", 
    href: "/settings",
    icon: <IconSettings className="text-neutral-700 dark:text-neutral-200 h-5 w-5 flex-shrink-0" />
  }
]

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const { signOut } = useClerk()

  const handleLogout = async () => {
    await signOut({ redirectUrl: '/login' })
  }

  return (
    <div className="flex h-screen">
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10">
          <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
            <div className="mt-8 flex flex-col gap-2">
              {links.map((link, idx) => (
                <SidebarLink key={idx} link={link} />
              ))}
            </div>
          </div>
          <div>
            <button 
              onClick={handleLogout}
              className="flex items-center justify-start gap-2 group/sidebar py-2 w-full hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md px-2 transition-colors"
              title="Logout"
            >
              <IconLogout className="text-neutral-700 dark:text-neutral-200 h-5 w-5 flex-shrink-0" />
            </button>
          </div>
        </SidebarBody>
      </Sidebar>
      <div className="flex-1 overflow-auto">
        {children}
      </div>
    </div>
  )
} 