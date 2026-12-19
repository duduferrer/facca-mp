"use client";
import { ReactNode } from "react";
import { Button } from "./ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog";

// Botão que pede confirmação antes de agir (usado para excluir).
const ConfirmButton = ({
  children,
  title,
  description,
  confirmLabel = "Excluir",
  onConfirm,
  size = "sm",
  variant = "outline",
}: {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  size?: "sm" | "default";
  variant?: "outline" | "destructive" | "default";
}) => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button size={size} variant={variant}>
        {children}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogTitle>{title}</AlertDialogTitle>
      <AlertDialogDescription>{description}</AlertDialogDescription>
      <div className="flex justify-end gap-2">
        <AlertDialogCancel>Cancelar</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
      </div>
    </AlertDialogContent>
  </AlertDialog>
);

export default ConfirmButton;
