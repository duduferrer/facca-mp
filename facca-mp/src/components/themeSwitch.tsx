"use client";
import { MoonIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Switch } from "./ui/switch";

// Liga e desliga o tema escuro. O valor fica salvo pelo next-themes.
const ThemeSwitch = ({ withLabel = false }: { withLabel?: boolean }) => {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme == "dark";
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <MoonIcon className="size-5" />
      {withLabel ? <span className="flex-1 text-base">Tema escuro</span> : <></>}
      <Switch
        checked={dark}
        onCheckedChange={(on) => setTheme(on ? "dark" : "light")}
        aria-label="Tema escuro"
      />
    </label>
  );
};

export default ThemeSwitch;
