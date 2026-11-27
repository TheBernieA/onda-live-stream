import { BackgroundOptions } from '../backgrounds/BackgroundOptions';
import { LogoControls } from '../overlay/LogoControls';
import { Card, PageHeader } from './parts';

export function BrandingSection() {
  return (
    <>
      <PageHeader title="Logo & background">
        Your logo on every scene, and what’s behind you on camera. Both can also be changed from the
        buttons above the preview, without leaving the studio.
      </PageHeader>
      <Card title="Logo">
        <div className="-mx-2 max-w-md">
          <LogoControls />
        </div>
      </Card>
      <Card title="Background">
        <div className="-mx-3">
          <BackgroundOptions sendLive="top" />
        </div>
      </Card>
    </>
  );
}
