// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { publicApi } from '@/api/public';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { useI18n } from '@/lib/i18n-context';
import PublicIncidentReport from '@/pages/incidents/PublicIncidentReport';
import { isAxiosError } from 'axios';

export const Route = createFileRoute('/public/report/$assetId')({
  component: AssetReportRoute,
});

function AssetReportRoute() {
  const { assetId } = Route.useParams();
  const { m } = useI18n();
  const asset = useQuery({
    queryKey: ['public-asset', assetId],
    queryFn: () => publicApi.getPublicAsset(assetId),
    retry: false,
  });

  if (asset.data?.asset_code) {
    return <PublicIncidentReport key={assetId} asset={asset.data} />;
  }

  const unavailable = !asset.error || (isAxiosError(asset.error) && asset.error.response?.status === 404);
  const status = asset.isFetching
    ? m.report.assetLoading
    : unavailable ? m.report.assetUnavailable : m.report.assetLoadError;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-32 pb-16">
        <h1 className="text-2xl font-bold">{m.report.title}</h1>
        <p role="status" className="mt-3">{status}</p>
        {!asset.isFetching && (
          <div className="mt-4 flex flex-wrap gap-4">
            {!unavailable && (
              <button type="button" className="underline" onClick={() => void asset.refetch()}>
                {m.report.assetRetry}
              </button>
            )}
            <Link to="/public/report" className="underline">{m.report.reportWithoutAsset}</Link>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
