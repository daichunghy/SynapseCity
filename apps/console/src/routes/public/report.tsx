// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { createFileRoute, Outlet, useMatch } from '@tanstack/react-router';
import PublicIncidentReport from '@/pages/incidents/PublicIncidentReport';

export const Route = createFileRoute('/public/report')({
  component: ReportRoute,
});

function ReportRoute() {
  const assetReport = useMatch({ from: '/public/report/$assetId', shouldThrow: false });
  return assetReport ? <Outlet /> : <PublicIncidentReport />;
}
