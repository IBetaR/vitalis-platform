"use client"

import { useState } from "react"
import { Menu } from "lucide-react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { AppSidebar } from "@/components/layout/app-sidebar"

interface MobileNavProps {
  userRole?: string
  userSpecialty?: string
  userId?: string
  isDepartmentHead?: boolean
}

export function MobileNav({
  userRole,
  userSpecialty,
  userId,
  isDepartmentHead,
}: MobileNavProps) {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 shrink-0 rounded-lg lg:hidden"
        >
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle Navigation Menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-[min(86vw,20rem)] max-w-80 border-r-0 p-0"
      >
        <SheetTitle className="sr-only">Vitalis Navigation</SheetTitle>
        <SheetDescription className="sr-only">
          Primary dashboard navigation menu
        </SheetDescription>
        <AppSidebar
          className="w-full border-r-0"
          userRole={userRole}
          userSpecialty={userSpecialty}
          userId={userId}
          isDepartmentHead={isDepartmentHead}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  )
}
