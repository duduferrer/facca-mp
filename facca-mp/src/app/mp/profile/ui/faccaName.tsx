"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getMyFaccaName } from "@/app/utils/db/facca/linkRequests";

// Só para ver: o nome da FACCA ligado a esta conta.
const FaccaName = () => {
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    getMyFaccaName().then((value) => {
      setName(value);
      setLoaded(true);
    });
  }, []);

  if (!loaded || name === undefined) return <></>;
  return (
    <p>
      Nome na FACCA:{" "}
      {name ? (
        <strong>{name}</strong>
      ) : (
        <span className="text-secondary-foreground">
          nenhum ainda.{" "}
          <Link href="/facca" className="underline">
            Pedir ligação
          </Link>
        </span>
      )}
    </p>
  );
};

export default FaccaName;
