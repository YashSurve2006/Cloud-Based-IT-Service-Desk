import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  Cpu,
  HardDrive,
  History,
  KeyRound,
  Laptop,
  Monitor,
  Network,
  Package,
  RefreshCw,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  addMaintenanceRecord,
  getEndpointProfile,
  retrieveLapsPassword,
  rotateLapsPassword,
  saveHardwareSpecs,
  saveNetworkInfo,
  saveOsInfo,
  saveSecurityInfo,
  transferAsset,
} from '../services/enterpriseService';
import { listUsers } from '../services/userService';
import {
  ASSET_CATEGORY_LABELS,
  ASSET_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  ROLES,
} from '../utils/constants';
import { extractApiErrorMessage, formatDate, formatDateTime } from '../utils/formatters';

const TABS = [
  { key: 'overview', label: 'Overview', icon: Monitor },
  { key: 'hardware', label: 'Hardware', icon: Cpu },
  { key: 'os', label: 'Operating System', icon: HardDrive },
  { key: 'employee', label: 'Assigned Employee', icon: UserCheck },
  { key: 'software', label: 'Installed Software', icon: Package },
  { key: 'm365', label: 'Microsoft Licenses', icon: ShieldCheck },
  { key: 'network', label: 'Network Info', icon: Network },
  { key: 'security', label: 'Security & LAPS', icon: Shield },
  { key: 'maintenance', label: 'Maintenance', icon: Wrench },
  { key: 'activity', label: 'Activity History', icon: Activity },
];

function getDeviceIcon(category) {
  if (category === 'SERVER') return Server;
  if (category === 'MOBILE') return Smartphone;
  if (category === 'DESKTOP' || category === 'WORKSTATION' || category === 'MONITOR') return Monitor;
  return Laptop;
}

function Field({ label, value, mono = false }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 text-sm text-slate-900 ${mono ? 'font-mono text-xs' : ''}`}>
        {value !== null && value !== undefined && value !== '' ? value : <span className="italic text-slate-400">Not recorded</span>}
      </dd>
    </div>
  );
}

function InputField({ label, value, onChange, type = 'text', placeholder = '' }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-700">{label}</label>
      <input
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
      />
    </div>
  );
}

export function AssetDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;
  const isStaff = isAdmin || user?.roleCode === ROLES.TECHNICIAN;

  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [tab, setTab] = useState('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Editable forms
  const [hwForm, setHwForm] = useState({});
  const [osForm, setOsForm] = useState({});
  const [netForm, setNetForm] = useState({});
  const [secForm, setSecForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Modals
  const [maintOpen, setMaintOpen] = useState(false);
  const [maintForm, setMaintForm] = useState({ maintenanceType: 'PREVENTIVE', summary: '', details: '', vendor: '', cost: '', nextDueDate: '' });
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ newUserId: '', department: '', location: '', conditionNote: '', accessories: '', notes: '' });

  // LAPS state (ephemeral, never persisted)
  const [lapsModal, setLapsModal] = useState(null); // 'retrieve' | 'rotate'
  const [lapsReason, setLapsReason] = useState('');
  const [lapsSim, setLapsSim] = useState(false);
  const [lapsResult, setLapsResult] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await getEndpointProfile(id);
      setProfile(data);
      setHwForm(data.hardware || {});
      setOsForm({ ...(data.osInfo || {}), productKey: '' });
      setNetForm(data.networkInfo || {});
      setSecForm(data.securityInfo || {});
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load endpoint profile.'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) {
      listUsers({ limit: 100, isActive: 'true' })
        .then((res) => setUsers(res.users || []))
        .catch(() => {});
    }
  }, [isAdmin]);

  async function saveSection(fn, payload, label) {
    setSaving(true);
    try {
      await fn(id, payload);
      toast.success(`${label} saved.`);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `Failed saving ${label}.`));
    } finally {
      setSaving(false);
    }
  }

  async function handleLapsSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setLapsResult(null);
    try {
      const res =
        lapsModal === 'rotate'
          ? await rotateLapsPassword(id, { reason: lapsReason.trim(), allowSimulation: lapsSim })
          : await retrieveLapsPassword(id, { reason: lapsReason.trim(), allowSimulation: lapsSim });
      setLapsResult(res);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'LAPS operation failed.'));
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading endpoint profile..." />;
  if (error || !profile) {
    return (
      <div>
        <Link to="/assets" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Assets
        </Link>
        <ErrorState title="Could not open device" message={error || 'Device not found.'} onRetry={load} />
      </div>
    );
  }

  const { asset, hardware, osInfo, networkInfo, securityInfo, maintenanceHistory, assignmentHistory, activityHistory, installedSoftware, assignedEmployeeProfile, microsoftLicenses, lapsStatus, lapsAudit } = profile;
  const DeviceIcon = getDeviceIcon(asset.category);
  const warrantyExpired = asset.warrantyExpiry && new Date(asset.warrantyExpiry) < new Date();

  return (
    <div>
      <Link to={isStaff ? '/assets' : '/my-assets'} className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Inventory
      </Link>

      {/* Header */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white">
              <DeviceIcon className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">{asset.assetTag}</span>
                {asset.hostname ? <span className="rounded bg-brand-50 px-2 py-0.5 font-mono text-xs font-semibold text-brand-700">{asset.hostname}</span> : null}
                <StatusBadge variant={asset.status} label={ASSET_STATUS_LABELS[asset.status] || asset.status} dot />
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {ASSET_CATEGORY_LABELS[asset.category] || asset.category}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">{asset.assetName}</h1>
              <p className="text-xs text-slate-500">
                {asset.brand} {asset.model} · SN: <span className="font-mono text-slate-700">{asset.serialNumber}</span>
                {asset.department ? ` · ${asset.department}` : ''}
                {asset.location ? ` · ${asset.location}` : ''}
              </p>
            </div>
          </div>

          {isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTransferOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> Assign / Transfer
              </button>
              <button
                type="button"
                onClick={() => setMaintOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <Wrench className="h-3.5 w-3.5" /> Log Maintenance
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
        {TABS.filter((t) => isStaff || !['security', 'maintenance', 'activity', 'm365'].includes(t.key)).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        {tab === 'overview' ? (
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Asset Tag" value={asset.assetTag} mono />
            <Field label="Hostname" value={asset.hostname} mono />
            <Field label="Serial Number" value={asset.serialNumber} mono />
            <Field label="Device Type" value={ASSET_CATEGORY_LABELS[asset.category] || asset.category} />
            <Field label="Brand / Manufacturer" value={asset.manufacturer || asset.brand} />
            <Field label="Model" value={asset.model} />
            <Field label="Department" value={asset.department} />
            <Field label="Location" value={asset.location} />
            <Field label="Vendor" value={asset.vendor} />
            <Field label="Purchase Date" value={formatDate(asset.purchaseDate)} />
            <Field
              label="Purchase Cost"
              value={
                asset.purchaseCost !== null && asset.purchaseCost !== undefined
                  ? `$${Number(asset.purchaseCost).toFixed(2)}`
                  : null
              }
            />
            <Field
              label="Warranty Status"
              value={
                asset.warrantyExpiry
                  ? `${formatDate(asset.warrantyExpiry)} (${warrantyExpired ? 'Expired' : 'Active'})`
                  : null
              }
            />
            <Field
              label="Assigned Employee"
              value={
                asset.currentAssignee ? (
                  isStaff ? (
                    <Link to={`/directory/employees/${asset.currentAssignee.userId}`} className="font-semibold text-brand-700 hover:underline">
                      {asset.currentAssignee.fullName}
                    </Link>
                  ) : asset.currentAssignee.fullName
                ) : 'Unassigned'
              }
            />
            <Field label="Last Seen" value={formatDateTime(asset.lastSeenAt)} />
            <Field label="Last Updated" value={formatDateTime(asset.updatedAt)} />
            <Field label="Handover Ref" value={asset.currentAssignee?.handoverNumber} mono />
          </dl>
        ) : null}

        {tab === 'hardware' ? (
          isAdmin ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSection(saveHardwareSpecs, {
                  processor: hwForm.processor || null,
                  ram: hwForm.ram || null,
                  storageCapacity: hwForm.storageCapacity || null,
                  storageType: hwForm.storageType || null,
                  graphicsCard: hwForm.graphicsCard || null,
                  motherboard: hwForm.motherboard || null,
                  macAddress: hwForm.macAddress || null,
                  ipAddress: hwForm.ipAddress || null,
                  biosVersion: hwForm.biosVersion || null,
                  deviceArchitecture: hwForm.deviceArchitecture || null,
                }, 'Hardware specifications');
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InputField label="Processor (CPU)" value={hwForm.processor} onChange={(v) => setHwForm({ ...hwForm, processor: v })} placeholder="Intel Core i7-1365U" />
                <InputField label="RAM" value={hwForm.ram} onChange={(v) => setHwForm({ ...hwForm, ram: v })} placeholder="32 GB DDR5" />
                <InputField label="Storage Capacity" value={hwForm.storageCapacity} onChange={(v) => setHwForm({ ...hwForm, storageCapacity: v })} placeholder="512 GB" />
                <InputField label="Storage Type" value={hwForm.storageType} onChange={(v) => setHwForm({ ...hwForm, storageType: v })} placeholder="NVMe SSD" />
                <InputField label="Graphics Card" value={hwForm.graphicsCard} onChange={(v) => setHwForm({ ...hwForm, graphicsCard: v })} />
                <InputField label="Motherboard" value={hwForm.motherboard} onChange={(v) => setHwForm({ ...hwForm, motherboard: v })} />
                <InputField label="MAC Address" value={hwForm.macAddress} onChange={(v) => setHwForm({ ...hwForm, macAddress: v })} />
                <InputField label="IP Address" value={hwForm.ipAddress} onChange={(v) => setHwForm({ ...hwForm, ipAddress: v })} />
                <InputField label="BIOS Version" value={hwForm.biosVersion} onChange={(v) => setHwForm({ ...hwForm, biosVersion: v })} />
                <InputField label="Architecture" value={hwForm.deviceArchitecture} onChange={(v) => setHwForm({ ...hwForm, deviceArchitecture: v })} placeholder="x64 / ARM64" />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Hardware Specs'}
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Processor" value={hardware?.processor} />
              <Field label="RAM" value={hardware?.ram} />
              <Field label="Storage" value={hardware?.storageCapacity ? `${hardware.storageCapacity} ${hardware.storageType || ''}` : null} />
              <Field label="Graphics Card" value={hardware?.graphicsCard} />
              <Field label="Motherboard" value={hardware?.motherboard} />
              <Field label="MAC Address" value={hardware?.macAddress} mono />
              <Field label="IP Address" value={hardware?.ipAddress} mono />
              <Field label="BIOS Version" value={hardware?.biosVersion} mono />
              <Field label="Architecture" value={hardware?.deviceArchitecture} />
            </dl>
          )
        ) : null}

        {tab === 'os' ? (
          isAdmin ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSection(saveOsInfo, {
                  operatingSystem: osForm.operatingSystem || null,
                  windowsEdition: osForm.windowsEdition || null,
                  windowsVersion: osForm.windowsVersion || null,
                  osBuild: osForm.osBuild || null,
                  productKeyStatus: osForm.productKeyStatus || 'UNKNOWN',
                  productKey: osForm.productKey || null,
                  activationStatus: osForm.activationStatus || 'UNKNOWN',
                  osInstallDate: osForm.osInstallDate || null,
                }, 'Operating system info');
              }}
              className="space-y-4"
            >
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Security Notice: Plaintext Windows product keys are automatically masked server-side before saving (only the last 5 characters are stored).
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InputField label="Operating System" value={osForm.operatingSystem} onChange={(v) => setOsForm({ ...osForm, operatingSystem: v })} placeholder="Windows 11" />
                <InputField label="Windows Edition" value={osForm.windowsEdition} onChange={(v) => setOsForm({ ...osForm, windowsEdition: v })} placeholder="Enterprise / Pro" />
                <InputField label="Windows Version" value={osForm.windowsVersion} onChange={(v) => setOsForm({ ...osForm, windowsVersion: v })} placeholder="24H2" />
                <InputField label="OS Build" value={osForm.osBuild} onChange={(v) => setOsForm({ ...osForm, osBuild: v })} placeholder="26100.2894" />
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Product Key Status</label>
                  <select value={osForm.productKeyStatus || 'UNKNOWN'} onChange={(e) => setOsForm({ ...osForm, productKeyStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    {['UNKNOWN', 'OEM_EMBEDDED', 'VOLUME_LICENSE', 'RETAIL', 'UNLICENSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Activation Status</label>
                  <select value={osForm.activationStatus || 'UNKNOWN'} onChange={(e) => setOsForm({ ...osForm, activationStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    {['UNKNOWN', 'ACTIVATED', 'PENDING', 'EXPIRED', 'UNLICENSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <InputField label="Update Key (auto-masked)" value={osForm.productKey} onChange={(v) => setOsForm({ ...osForm, productKey: v })} placeholder={osInfo?.productKeyMasked || 'Will mask automatically'} />
                <InputField label="OS Install Date" type="date" value={osForm.osInstallDate} onChange={(v) => setOsForm({ ...osForm, osInstallDate: v })} />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                  Save OS Info
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Operating System" value={osInfo?.operatingSystem} />
              <Field label="Edition" value={osInfo?.windowsEdition} />
              <Field label="Version" value={osInfo?.windowsVersion} />
              <Field label="OS Build" value={osInfo?.osBuild} mono />
              <Field label="Key Status" value={osInfo?.productKeyStatus} />
              <Field label="Masked Key Identifier" value={osInfo?.productKeyMasked} mono />
              <Field label="Activation Status" value={osInfo?.activationStatus} />
              <Field label="Install Date" value={formatDate(osInfo?.osInstallDate)} />
            </dl>
          )
        ) : null}

        {tab === 'employee' ? (
          <div className="space-y-6">
            {assignedEmployeeProfile ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current Assigned Employee</p>
                    <Link to={`/directory/employees/${assignedEmployeeProfile.id}`} className="mt-1 block text-lg font-semibold text-brand-700 hover:underline">
                      {assignedEmployeeProfile.fullName}
                    </Link>
                    <p className="text-xs text-slate-600">
                      {assignedEmployeeProfile.employeeCode} · {assignedEmployeeProfile.email} · {assignedEmployeeProfile.department || 'No dept'}
                      {assignedEmployeeProfile.designation ? ` · ${assignedEmployeeProfile.designation}` : ''}
                    </p>
                  </div>
                  <Link to={`/directory/employees/${assignedEmployeeProfile.id}`} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    Open Employee IT Profile
                  </Link>
                </div>
                <dl className="mt-4 grid gap-4 sm:grid-cols-3">
                  <Field label="Reporting Manager" value={assignedEmployeeProfile.manager?.fullName} />
                  <Field label="Assigned Date" value={formatDateTime(asset.currentAssignee?.assignedAt)} />
                  <Field label="Handover Record" value={asset.currentAssignee?.handoverNumber} mono />
                </dl>
              </div>
            ) : (
              <p className="text-sm text-slate-500">This device is not currently assigned to an employee.</p>
            )}

            <div>
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <History className="h-4 w-4 text-slate-500" /> Assignment &amp; Handover History
              </h3>
              {assignmentHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No assignment records yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Handover #</th>
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Assigned</th>
                        <th className="px-3 py-2">Returned</th>
                        <th className="px-3 py-2">Accessories</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {assignmentHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="px-3 py-2 font-mono">{h.handoverNumber || '—'}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{h.user.fullName}</td>
                          <td className="px-3 py-2"><StatusBadge variant={h.isActive ? 'ASSIGNED' : 'CLOSED'} label={h.handoverStatus} /></td>
                          <td className="px-3 py-2">{formatDate(h.assignedAt)}</td>
                          <td className="px-3 py-2">{h.returnedAt ? formatDate(h.returnedAt) : 'Active'}</td>
                          <td className="px-3 py-2 text-slate-600">{h.accessories || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === 'software' ? (
          installedSoftware.length === 0 ? (
            <p className="text-sm text-slate-500">No software licenses assigned directly to this device. Manage catalog &amp; assignments in <Link to="/software" className="font-semibold text-brand-700 hover:underline">Software Inventory</Link>.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Software</th>
                    <th className="px-3 py-2">Publisher</th>
                    <th className="px-3 py-2">Version</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Assigned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {installedSoftware.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-semibold text-slate-900">{s.softwareName}</td>
                      <td className="px-3 py-2">{s.publisher}</td>
                      <td className="px-3 py-2 font-mono">{s.version || '—'}</td>
                      <td className="px-3 py-2"><StatusBadge variant={s.status === 'ACTIVE' ? 'RESOLVED' : 'CLOSED'} label={s.status} /></td>
                      <td className="px-3 py-2">{formatDate(s.assignedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {tab === 'm365' ? (
          microsoftLicenses.length === 0 ? (
            <p className="text-sm text-slate-500">No active Microsoft 365 licenses for the assigned employee.</p>
          ) : (
            <div className="space-y-3">
              {microsoftLicenses.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{m.licenseName}</p>
                      <p className="font-mono text-xs text-slate-500">{m.skuPartNumber} · Source: {m.sourceMode}</p>
                    </div>
                    <StatusBadge variant="ASSIGNED" label={m.assignmentStatus} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(m.enabledServices || []).map((svc) => (
                      <span key={svc} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-medium text-brand-700">{svc}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}

        {tab === 'network' ? (
          isAdmin ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSection(saveNetworkInfo, {
                  hostname: netForm.hostname || null,
                  domainName: netForm.domainName || null,
                  ipAddress: netForm.ipAddress || null,
                  macAddress: netForm.macAddress || null,
                  dnsServer: netForm.dnsServer || null,
                  gateway: netForm.gateway || null,
                  networkAdapter: netForm.networkAdapter || null,
                  connectionType: netForm.connectionType || 'UNKNOWN',
                  vpnStatus: netForm.vpnStatus || 'UNKNOWN',
                }, 'Network information');
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InputField label="Hostname" value={netForm.hostname} onChange={(v) => setNetForm({ ...netForm, hostname: v })} />
                <InputField label="Domain" value={netForm.domainName} onChange={(v) => setNetForm({ ...netForm, domainName: v })} />
                <InputField label="IP Address" value={netForm.ipAddress} onChange={(v) => setNetForm({ ...netForm, ipAddress: v })} />
                <InputField label="MAC Address" value={netForm.macAddress} onChange={(v) => setNetForm({ ...netForm, macAddress: v })} />
                <InputField label="DNS Server" value={netForm.dnsServer} onChange={(v) => setNetForm({ ...netForm, dnsServer: v })} />
                <InputField label="Gateway" value={netForm.gateway} onChange={(v) => setNetForm({ ...netForm, gateway: v })} />
                <InputField label="Network Adapter" value={netForm.networkAdapter} onChange={(v) => setNetForm({ ...netForm, networkAdapter: v })} />
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Connection Type</label>
                  <select value={netForm.connectionType || 'UNKNOWN'} onChange={(e) => setNetForm({ ...netForm, connectionType: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    {['UNKNOWN', 'ETHERNET', 'WIFI', 'BOTH', 'CELLULAR'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">VPN Status</label>
                  <select value={netForm.vpnStatus || 'UNKNOWN'} onChange={(e) => setNetForm({ ...netForm, vpnStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    {['UNKNOWN', 'CONNECTED', 'DISCONNECTED', 'NOT_CONFIGURED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700">Save Network Info</button>
              </div>
            </form>
          ) : (
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Hostname" value={networkInfo?.hostname} mono />
              <Field label="Domain" value={networkInfo?.domainName} />
              <Field label="IP Address" value={networkInfo?.ipAddress} mono />
              <Field label="MAC Address" value={networkInfo?.macAddress} mono />
              <Field label="DNS Server" value={networkInfo?.dnsServer} mono />
              <Field label="Gateway" value={networkInfo?.gateway} mono />
              <Field label="Adapter" value={networkInfo?.networkAdapter} />
              <Field label="Connection" value={networkInfo?.connectionType} />
              <Field label="VPN Status" value={networkInfo?.vpnStatus} />
              <Field label="Last Check-in" value={formatDateTime(networkInfo?.lastDeviceCheckin)} />
            </dl>
          )
        ) : null}

        {tab === 'security' ? (
          <div className="space-y-6">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">Windows LAPS Status: {lapsStatus?.mode}</p>
                  <p className="mt-0.5 text-amber-800">
                    Local admin passwords are never stored in MySQL or application logs. Access requires explicit authorization and reason auditing.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setLapsResult(null); setLapsReason(''); setLapsModal('retrieve'); }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Retrieve LAPS Password
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLapsResult(null); setLapsReason(''); setLapsModal('rotate'); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Rotate LAPS
                  </button>
                </div>
              </div>
            </div>

            {isAdmin ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSection(saveSecurityInfo, {
                    localAdminAccount: secForm.localAdminAccount || null,
                    localAdminStatus: secForm.localAdminStatus || 'UNKNOWN',
                    lapsEnabled: Boolean(secForm.lapsEnabled),
                    lapsManagementStatus: secForm.lapsManagementStatus || 'NOT_CONFIGURED',
                    bitlockerStatus: secForm.bitlockerStatus || 'UNKNOWN',
                    antivirusStatus: secForm.antivirusStatus || 'UNKNOWN',
                    complianceStatus: secForm.complianceStatus || 'UNKNOWN',
                    notes: secForm.notes || null,
                  }, 'Endpoint security metadata');
                }}
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <InputField label="Local Admin Account" value={secForm.localAdminAccount} onChange={(v) => setSecForm({ ...secForm, localAdminAccount: v })} placeholder="localadmin" />
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">LAPS Management</label>
                    <select value={secForm.lapsManagementStatus || 'NOT_CONFIGURED'} onChange={(e) => setSecForm({ ...secForm, lapsManagementStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {['NOT_CONFIGURED', 'MANAGED_LOCAL', 'MANAGED_AD', 'MANAGED_ENTRA', 'ERROR'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">BitLocker</label>
                    <select value={secForm.bitlockerStatus || 'UNKNOWN'} onChange={(e) => setSecForm({ ...secForm, bitlockerStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {['UNKNOWN', 'ENCRYPTED', 'NOT_ENCRYPTED', 'SUSPENDED'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Antivirus</label>
                    <select value={secForm.antivirusStatus || 'UNKNOWN'} onChange={(e) => setSecForm({ ...secForm, antivirusStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {['UNKNOWN', 'HEALTHY', 'OUTDATED', 'DISABLED'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Compliance</label>
                    <select value={secForm.complianceStatus || 'UNKNOWN'} onChange={(e) => setSecForm({ ...secForm, complianceStatus: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {['UNKNOWN', 'COMPLIANT', 'NON_COMPLIANT', 'GRACE_PERIOD'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pt-6 text-xs font-medium text-slate-700">
                    <input type="checkbox" checked={Boolean(secForm.lapsEnabled)} onChange={(e) => setSecForm({ ...secForm, lapsEnabled: e.target.checked })} />
                    LAPS Policy Enabled
                  </label>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700">Save Security Profile</button>
                </div>
              </form>
            ) : (
              <dl className="grid gap-5 sm:grid-cols-3">
                <Field label="Local Admin Account" value={securityInfo?.localAdminAccount} mono />
                <Field label="LAPS Management" value={securityInfo?.lapsManagementStatus} />
                <Field label="BitLocker" value={securityInfo?.bitlockerStatus} />
                <Field label="Antivirus" value={securityInfo?.antivirusStatus} />
                <Field label="Compliance" value={securityInfo?.complianceStatus} />
                <Field label="Last Rotated" value={formatDateTime(securityInfo?.lapsLastRotatedAt)} />
              </dl>
            )}

            {lapsAudit.length > 0 ? (
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">Recent LAPS Audit Log</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                  {lapsAudit.map((a) => (
                    <li key={a.id} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                      <span><strong>{a.operationType}</strong> · {a.executionStatus} · by {a.performedBy.fullName}</span>
                      <span className="text-slate-400">{formatDateTime(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'maintenance' ? (
          maintenanceHistory.length === 0 ? (
            <p className="text-sm text-slate-500">No maintenance records logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Summary</th>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Cost</th>
                    <th className="px-3 py-2">Performed By</th>
                    <th className="px-3 py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {maintenanceHistory.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-medium">{MAINTENANCE_TYPE_LABELS[m.maintenanceType] || m.maintenanceType}</td>
                      <td className="px-3 py-2 text-slate-900">{m.summary}</td>
                      <td className="px-3 py-2">{m.vendor || '—'}</td>
                      <td className="px-3 py-2 tabular-nums">{m.cost !== null ? `$${m.cost.toFixed(2)}` : '—'}</td>
                      <td className="px-3 py-2">{m.performedBy.fullName}</td>
                      <td className="px-3 py-2">{formatDate(m.performedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {tab === 'activity' ? (
          activityHistory.length === 0 ? (
            <p className="text-sm text-slate-500">No recorded activity yet.</p>
          ) : (
            <ol className="space-y-3 border-l border-slate-200 pl-4 text-xs">
              {activityHistory.map((a) => (
                <li key={a.id}>
                  <p className="font-semibold text-slate-900">{a.description}</p>
                  <p className="text-slate-500">{a.actorName} · {formatDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          )
        ) : null}
      </div>

      {/* Maintenance Modal */}
      <Modal isOpen={maintOpen} onClose={() => setMaintOpen(false)} title="Log Device Maintenance" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSection(addMaintenanceRecord, {
              ...maintForm,
              cost: maintForm.cost === '' ? null : Number(maintForm.cost),
              nextDueDate: maintForm.nextDueDate || null,
            }, 'Maintenance record');
            setMaintOpen(false);
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Type</label>
            <select value={maintForm.maintenanceType} onChange={(e) => setMaintForm({ ...maintForm, maintenanceType: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {Object.entries(MAINTENANCE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <InputField label="Summary *" value={maintForm.summary} onChange={(v) => setMaintForm({ ...maintForm, summary: v })} />
          <InputField label="Vendor" value={maintForm.vendor} onChange={(v) => setMaintForm({ ...maintForm, vendor: v })} />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Cost" type="number" value={maintForm.cost} onChange={(v) => setMaintForm({ ...maintForm, cost: v })} />
            <InputField label="Next Due Date" type="date" value={maintForm.nextDueDate} onChange={(v) => setMaintForm({ ...maintForm, nextDueDate: v })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMaintOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" disabled={saving || !maintForm.summary} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal isOpen={transferOpen} onClose={() => setTransferOpen(false)} title={`Assign / Transfer ${asset.assetTag}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSection(transferAsset, {
              newUserId: Number(transferForm.newUserId),
              department: transferForm.department || null,
              location: transferForm.location || null,
              conditionNote: transferForm.conditionNote || null,
              accessories: transferForm.accessories || null,
              notes: transferForm.notes || null,
            }, 'Device transfer / handover');
            setTransferOpen(false);
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Receiving Employee *</label>
            <select required value={transferForm.newUserId} onChange={(e) => setTransferForm({ ...transferForm, newUserId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select employee...</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.employeeCode})</option>)}
            </select>
          </div>
          <InputField label="Department" value={transferForm.department} onChange={(v) => setTransferForm({ ...transferForm, department: v })} />
          <InputField label="Location" value={transferForm.location} onChange={(v) => setTransferForm({ ...transferForm, location: v })} />
          <InputField label="Included Accessories (Charger, Bag, Mouse...)" value={transferForm.accessories} onChange={(v) => setTransferForm({ ...transferForm, accessories: v })} />
          <InputField label="Condition / Notes" value={transferForm.conditionNote} onChange={(v) => setTransferForm({ ...transferForm, conditionNote: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" disabled={saving || !transferForm.newUserId} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Confirm Handover</button>
          </div>
        </form>
      </Modal>

      {/* LAPS Modal */}
      <Modal
        isOpen={Boolean(lapsModal)}
        onClose={() => { setLapsModal(null); setLapsResult(null); }}
        title={lapsModal === 'rotate' ? 'Rotate Windows LAPS Password' : 'Retrieve Windows LAPS Password'}
        subtitle={`Endpoint: ${asset.hostname || asset.assetTag} — Audited Privileged Action`}
        size="md"
      >
        <form onSubmit={handleLapsSubmit} className="space-y-4">
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Connector mode: <strong>{lapsStatus?.mode}</strong>. Secrets are never saved in MySQL or logs.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reason / Ticket Reference *</label>
            <input required minLength={5} value={lapsReason} onChange={(e) => setLapsReason(e.target.value)} placeholder="e.g., TKT-2027-0014 driver installation" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          {lapsStatus?.simulationAllowed ? (
            <label className="flex items-center gap-2 text-xs text-amber-800">
              <input type="checkbox" checked={lapsSim} onChange={(e) => setLapsSim(e.target.checked)} />
              Development-only simulation mode (does not touch real Windows LAPS)
            </label>
          ) : null}
          {lapsResult ? (
            <div className={`rounded-lg border p-3 text-xs ${lapsResult.status === 'UNAVAILABLE' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              <p className="font-semibold">Status: {lapsResult.status} ({lapsResult.connectorMode})</p>
              <p className="mt-1">{lapsResult.message}</p>
              {lapsResult.ephemeralPassword ? (
                <p className="mt-2 rounded bg-white px-2.5 py-1.5 font-mono text-sm font-bold text-slate-900">
                  {lapsResult.ephemeralPassword}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setLapsModal(null); setLapsResult(null); }} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium">Close</button>
            <button type="submit" disabled={saving || lapsReason.trim().length < 5} className="rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Executing...' : 'Confirm & Execute'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
