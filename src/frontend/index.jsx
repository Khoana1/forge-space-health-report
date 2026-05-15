import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Button,
  DynamicTable,
  Heading,
  Inline,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tag,
  TagGroup,
  Text,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const pagesTableHead = {
  cells: [
    { key: 'title', content: 'Title' },
    { key: 'createdBy', content: 'Created by' },
    { key: 'createdAt', content: 'Created' },
    { key: 'labels', content: 'Labels' },
  ],
};

const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
};

const toPageRows = (pages = []) =>
  pages.map((p) => ({
    key: p.id,
    cells: [
      { key: 'title', content: <Text weight="bold">{p.title}</Text> },
      { key: 'createdBy', content: <Text>{p.createdBy}</Text> },
      { key: 'createdAt', content: <Text>{formatDate(p.createdAt)}</Text> },
      {
        key: 'labels',
        content: (
          <Text>{p.labels?.length ? p.labels.join(', ') : '—'}</Text>
        ),
      },
    ],
  }));

const App = () => {
  const context = useProductContext();
  const spaceKey = context?.extension?.space?.key;

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [labelBusy, setLabelBusy] = useState(false);
  const [labelMessage, setLabelMessage] = useState(null);

  const loadReport = useCallback(async () => {
    if (!spaceKey) return;
    setLoading(true);
    setError(null);
    setLabelMessage(null);
    try {
      const data = await invoke('getSpaceHealthReport', { spaceKey });
      setReport(data);
      const firstId = data?.recentPages?.[0]?.id ?? '';
      setSelectedPageId((prev) =>
        data?.recentPages?.some((p) => p.id === prev) ? prev : firstId
      );
    } catch (e) {
      setError(e?.message ?? 'Không tải được báo cáo space.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [spaceKey]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const pageSelectOptions = useMemo(
    () =>
      (report?.recentPages ?? []).map((p) => ({
        label: p.title,
        value: p.id,
      })),
    [report?.recentPages]
  );

  const selectedPageOption =
    pageSelectOptions.find((o) => o.value === selectedPageId) ?? pageSelectOptions[0];

  const handleAddReviewLabel = async () => {
    if (!selectedPageId) {
      setLabelMessage({ type: 'error', text: 'Chọn một page trước.' });
      return;
    }
    setLabelBusy(true);
    setLabelMessage(null);
    try {
      await invoke('addReviewLabel', { pageId: selectedPageId });
      setLabelMessage({ type: 'success', text: 'Đã thêm label review-needed.' });
      await loadReport();
    } catch (e) {
      setLabelMessage({
        type: 'error',
        text: e?.message ?? 'Không thêm được label.',
      });
    } finally {
      setLabelBusy(false);
    }
  };

  if (!context) {
    return <Spinner size="large" label="Đang tải ngữ cảnh…" />;
  }

  if (!spaceKey) {
    return (
      <SectionMessage appearance="warning" title="Thiếu space">
        <Text>Không lấy được space key từ Confluence.</Text>
      </SectionMessage>
    );
  }

  if (loading) {
    return <Spinner size="large" label="Đang tải Space Health Report…" />;
  }

  if (error) {
    return (
      <Stack space="space.200">
        <SectionMessage appearance="error" title="Lỗi">
          <Text>{error}</Text>
        </SectionMessage>
        <Button appearance="primary" onClick={loadReport}>
          Thử lại
        </Button>
      </Stack>
    );
  }

  return (
    <Stack space="space.250">
      <Stack space="space.100">
        <Heading as="h2">Space Health Report</Heading>
        <Text color="color.text.subtle">
          Space: <Text weight="bold">{report?.spaceKey ?? spaceKey}</Text>
        </Text>
        <Inline alignInline="end">
          <Button appearance="subtle" onClick={loadReport}>
            Làm mới
          </Button>
        </Inline>
      </Stack>

      <Stack space="space.100">
        <Text weight="semibold">Tổng số pages</Text>
        <Badge appearance="primary">{report?.totalPages ?? 0}</Badge>
      </Stack>

      <Stack space="space.150">
        <Heading as="h3">5 pages tạo gần nhất</Heading>
        <DynamicTable
          head={pagesTableHead}
          rows={toPageRows(report?.recentPages ?? [])}
          emptyView={
            <Text color="color.text.subtle">Chưa có page nào trong space.</Text>
          }
        />
      </Stack>

      <Stack space="space.150">
        <Heading as="h3">Top labels trong space</Heading>
        {(report?.topLabels ?? []).length === 0 ? (
          <Text color="color.text.subtle">Chưa có label nào trên pages.</Text>
        ) : (
          <TagGroup>
            {report.topLabels.map((item) => (
              <Tag key={item.name} text={`${item.name} (${item.count})`} />
            ))}
          </TagGroup>
        )}
      </Stack>

      <Stack space="space.150">
        <Heading as="h3">Thêm label review-needed</Heading>
        <Text color="color.text.subtle" size="small">
          Chọn một page (trong 5 page mới nhất) rồi gắn nhãn review-needed.
        </Text>
        {pageSelectOptions.length > 0 && selectedPageOption ? (
          <Select
            id="shr-page-select"
            name="pageId"
            options={pageSelectOptions}
            value={selectedPageOption}
            onChange={(opt) => setSelectedPageId(opt?.value ?? '')}
          />
        ) : (
          <Text color="color.text.subtle">Không có page để chọn.</Text>
        )}
        <Button
          appearance="primary"
          onClick={handleAddReviewLabel}
          isDisabled={labelBusy || !selectedPageId}
          isLoading={labelBusy}
        >
          Thêm label review-needed
        </Button>
        {labelMessage ? (
          <SectionMessage
            appearance={labelMessage.type === 'success' ? 'success' : 'error'}
          >
            <Text>{labelMessage.text}</Text>
          </SectionMessage>
        ) : null}
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
