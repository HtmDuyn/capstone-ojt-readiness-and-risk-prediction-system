import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/hooks/shared/useAuth';
import { ApiError } from '@/services/studentService';
import { studentSnapshots } from '@/utils/student/studentSnapshots';
import {
  allStudentPages,
  getOwnStudentIdentity,
  getStudyPeriods,
  studentGet,
} from '@/services/studentService';
import { subscribeVisibleRefresh } from '@/utils/shared/visibleRefresh';
import type {
  Named,
  StudentIdentityProfile,
  Registration,
  Window,
  StudyPeriod,
} from '@/types/student/portal';
import { useStudentResource } from '@/hooks/student/useStudentResource';

interface PortalContext {
  profile: StudentIdentityProfile | null;
  loading: boolean;
  refreshing: boolean;
  error: string;
  warnings: string[];
  registrationWindows: Window[];
  windowsLoading: boolean;
  semesterId: number | null;
  semesters: Named[];
  academicPeriods: StudyPeriod[];
  academicPeriodId: number | null;
  academicPeriodsLoading: boolean;
  selectAcademicPeriod: (id: number | null) => void;
  refresh: () => void;
  revision: number;
  mustChangePassword: boolean;
  unreadCount: number | null;
  setUnreadCount: (
    value: number | null | ((previous: number | null) => number | null),
  ) => void;
}
const Context = createContext<PortalContext | null>(null);
export function StudentPortalProvider({ children }: { children: ReactNode }) {
  const { user, token, logout } = useAuth();
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [ownedProfile, setOwnedProfile] = useState<{ token: string | null; profile: StudentIdentityProfile } | null>(null);
  // Hide the previous account immediately, before the new session's effects run.
  const profile = ownedProfile && ownedProfile.token === token && String(ownedProfile.profile.userId) === user?.id
    ? ownedProfile.profile : null;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [windows, setWindows] = useState<Window[]>([]);
  const [windowsLoading, setWindowsLoading] = useState(true);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [studyChoice, setStudyChoice] = useState<{ owner: string; id: number | null } | null>(null);
  const [revision, setRevision] = useState(0);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    const onUpdate=(event:Event)=>{
      const key=(event as CustomEvent<{key?:string}>).detail?.key;
      if(!key||!(key.startsWith('/ojt-registration-windows')||key.startsWith('/ojt-registrations')||!!profile&&key.startsWith(`/students/${profile.id}?include=academicProgress,ojtRegistrations,recruitmentAssignment`)))return;
      if(timer)clearTimeout(timer);timer=setTimeout(refresh,220);
    };
    window.addEventListener('student:read-cache-updated',onUpdate);
    return()=>{if(timer)clearTimeout(timer);window.removeEventListener('student:read-cache-updated',onUpdate);};
  },[profile?.id,refresh]);
  const assignedRecruitment = useStudentResource<StudentIdentityProfile['recruitmentAssignment']>(
    profile ? `student-recruitment-assignment:${profile.id}` : null,
    signal => studentGet('/students/me/recruitment-assignment', signal), { snapshot: true },
  );
  const recruitmentAssignment = profile && !assignedRecruitment.pending && !assignedRecruitment.error
    ? assignedRecruitment.data : assignedRecruitment.data ?? profile?.recruitmentAssignment ?? null;
  const currentProfile = useMemo(() => profile ? { ...profile, recruitmentAssignment,
    ojtSemesterId: recruitmentAssignment?.ojtSemesterId ?? profile.ojtSemesterId } : null, [profile, recruitmentAssignment]);
  const assignmentRefreshRef = useRef(assignedRecruitment.reload);
  const canRefreshAssignment = useRef(false);
  assignmentRefreshRef.current = assignedRecruitment.reload;
  canRefreshAssignment.current = !!profile && !assignedRecruitment.pending;
  useEffect(() => subscribeVisibleRefresh(() => assignmentRefreshRef.current(), {
    interval: 60_000, canRefresh: () => canRefreshAssignment.current,
  }), [profile?.id]);
  const studyCatalog = useStudentResource(
    profile && !loading ? `study-periods:${profile.id}` : null,
    signal => getStudyPeriods(signal), { snapshot: true },
  );
  const previousRevision = useRef(revision);
  useEffect(() => {
    if (previousRevision.current === revision) return;
    previousRevision.current = revision;
    assignedRecruitment.reload();
    studyCatalog.reload();
  }, [revision, assignedRecruitment.reload, studyCatalog.reload]);
  const academicPeriods = studyCatalog.data?.items ?? [];
  const studyOwner = profile ? `${token}:${profile.id}` : '';
  const academicPeriodId = studyChoice?.owner === studyOwner
    && (studyChoice.id === null || academicPeriods.some(item => item.id === studyChoice.id))
    ? studyChoice.id : studyCatalog.data?.currentAcademicPeriodId ?? academicPeriods[0]?.id ?? null;
  const selectAcademicPeriod = (id: number | null) => {
    if (studyOwner && (id === null || academicPeriods.some(item => item.id === id))) setStudyChoice({ owner: studyOwner, id });
  };

  // Leaving the Student portal (including logout) releases all displayed snapshots.
  useEffect(() => () => studentSnapshots.invalidate(), []);

  useEffect(() => {
    const controller = new AbortController();
    const ticket = studentSnapshots.scope(token);
    const revalidating = !!profileRef.current;
    setLoading(!revalidating);
    setRefreshing(revalidating);
    setError('');
    setWarnings([]);
    if (!revalidating) {
      setOwnedProfile(null);
      setWindows([]);
      setRegistrations([]);
      setUnreadCount(null);
    }
    setWindowsLoading(true);
    setMustChangePassword(false);
    Promise.resolve()
      .then(() => {
        controller.signal.throwIfAborted();
        return getOwnStudentIdentity(controller.signal, user ?? undefined, cached => {
          if (controller.signal.aborted || revalidating) return;
          setOwnedProfile({ token, profile: cached });
          setLoading(false);
          setRefreshing(true);
          const catalog = studentSnapshots.read<Window[]>(ticket, 'portal-windows:' + cached.id);
          if (catalog) setWindows(catalog.data);
        });
      })
      .then(async (own) => {
        if (controller.signal.aborted) return;
        setOwnedProfile({ token, profile: own });
        setRefreshing(false);
        // Profile and semester open the page. The scoped catalog updates separately;
        // notification contents/counts load only in the screens that display them.
        setLoading(false);
        const results = await Promise.allSettled([
          allStudentPages<Window>(
            '/ojt-registration-windows?view=catalog',
            controller.signal,
          ).then(items => {
            if (!controller.signal.aborted) {
              studentSnapshots.write(ticket, 'portal-windows:' + own.id, items);
              setWindows(items);
            }
            return items;
          }).finally(() => {
            if (!controller.signal.aborted) setWindowsLoading(false);
          }),
          (own.ojtRegistrations.total <= own.ojtRegistrations.items.length
            ? Promise.resolve(own.ojtRegistrations.items)
            : allStudentPages<Registration>('/ojt-registrations', controller.signal)
          ).then(items => {
            if (!controller.signal.aborted) setRegistrations(items);
            return items;
          }),
        ]);
        if (controller.signal.aborted) return;
        setWarnings(
          results.flatMap((result, index) =>
            result.status === 'rejected'
              ? [
                  ['Đợt OJT', 'Hồ sơ OJT'][index] +
                    ': ' +
                    (result.reason instanceof Error
                      ? result.reason.message
                      : 'Không tải được dữ liệu.'),
                ]
              : [],
          ),
        );
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted && err instanceof ApiError && err.code === 'PASSWORD_CHANGE_REQUIRED') {
          setMustChangePassword(true);
          return;
        }
        if (!controller.signal.aborted && err instanceof ApiError && err.status === 401) {
          logout();
          return;
        }
        if (!controller.signal.aborted) {
          const message = err instanceof Error ? err.message : 'Không tải được hồ sơ sinh viên.';
          if (revalidating) setWarnings(current => [...current, 'Cập nhật hồ sơ: ' + message]);
          else setError(message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      });
    return () => controller.abort();
  }, [token, user?.id, user?.email, logout, revision]);

  // The internship target is owned by the student, not a user-selectable study filter.
  const semesterId = recruitmentAssignment?.ojtSemesterId ?? profile?.ojtSemesterId ?? registrations[0]?.ojtSemesterId ?? null;
  // Read-only metadata for the internship screens; there is no OJT filter action.
  const semesters: Named[] = semesterId ? [{ id: semesterId,
    name: (recruitmentAssignment?.ojtSemesterId === semesterId ? recruitmentAssignment.semesterName : undefined)
      ?? windows.find(window => window.ojtSemesterId === semesterId)?.semester?.name
      ?? registrations.find(registration => registration.ojtSemesterId === semesterId)?.semester?.name
      ?? `Đợt OJT #${semesterId}` }] : [];

  return (
    <Context.Provider
      value={{
        profile: currentProfile,
        loading,
        refreshing,
        error,
        warnings: [...warnings, ...(studyCatalog.error ? ['Học kỳ theo dõi: ' + studyCatalog.error] : []),
          ...(assignedRecruitment.error ? ['Đợt OJT được gán: ' + assignedRecruitment.error] : [])],
        registrationWindows: profile ? windows : [],
        windowsLoading,
        semesterId,
        semesters,
        academicPeriods,
        academicPeriodId,
        academicPeriodsLoading: studyCatalog.pending,
        selectAcademicPeriod,
        refresh,
        revision,
        mustChangePassword,
        unreadCount,
        setUnreadCount,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useStudentPortal() {
  const value = useContext(Context);
  if (!value) throw new Error('StudentPortalProvider is required.');
  return value;
}
export const useOptionalStudentPortal = () => useContext(Context);
