import React from "react";
import useHikeAlerts from "../../hooks/useHikeAlerts";
import HikeAlertDialog from "./HikeAlertDialog";

//MH-24: mounted once for the whole app, so the alerts pop up over every page while staff are
//logged in. One pop-up at a time; the next one opens when it is acknowledged.
export default function HikeAlerts() {
  const { alert, position, total, acknowledge } = useHikeAlerts();
  if (!alert) return null;

  //A new key per alert: the next pop-up takes the focus on its own title
  return (
    <HikeAlertDialog
      key={alert.id}
      alert={alert}
      position={position}
      total={total}
      onAcknowledge={acknowledge}
    />
  );
}
