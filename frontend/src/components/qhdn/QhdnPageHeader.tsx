import type { ComponentProps } from 'react';
import { EnterpriseScreenHeader } from '@/components/enterprise/EnterpriseScreenHeader';

export function QhdnPageHeader(props: ComponentProps<typeof EnterpriseScreenHeader>) {
  return <EnterpriseScreenHeader {...props} />;
}
