import type { Member } from '../types/meeting';
import type {
  Favorite,
  FolderAccess,
  FolderMember,
  FolderSummary,
  WorkspaceMember,
  WorkspaceSummary,
} from '../types/workspace';
import { request } from './client';

/** 워크스페이스, 폴더 목록이 바뀌었을 때 window에 보내는 이벤트. 사이드 바가 듣고 다시 받는다 */
export const NAV_CHANGED_EVENT = 'nineouting:nav-changed';

/**
 * 성공하면 사이드 바에 알린다. 사이드 바는 화면이 바뀔 때만 새로 만들어져서, 같은 화면 안에서 만들거나 바꾸면
 * (예: 워크스페이스 화면에서 새 워크스페이스로 이동, 폴더 이름 바꾸기) 알려 주지 않으면 예전 목록이 남는다
 */
async function notifyNav<T>(pending: Promise<T>) {
  const result = await pending;
  window.dispatchEvent(new Event(NAV_CHANGED_EVENT));
  return result;
}

// workspace-service API (docs/services/workspace-service.md 4장)

export const WORKSPACE_ERROR_CODES = {
  folderNameDuplicated: 'FOLDER_NAME_DUPLICATED',
  ownerCannotLeave: 'OWNER_CANNOT_LEAVE',
  folderOwnerCannotLeave: 'FOLDER_OWNER_CANNOT_LEAVE',
} as const;

type WorkspaceRole = 'OWNER' | 'MEMBER';
type FolderAccessScope = 'ALL' | 'INVITED';

interface WorkspaceResponse {
  workspaceId: number;
  name: string;
  myRole: WorkspaceRole;
  lastVisited: boolean;
}

export interface WorkspaceDetail {
  workspaceId: number;
  name: string;
  /** REQ-163 워크스페이스 설명 (없으면 빈 글자) */
  description: string;
  isOwner: boolean;
  memberCount: number;
  /** REQ-199 회의록 기본 양식. null이면 서비스 기본 양식 */
  defaultTemplateId: number | null;
  /** REQ-198 소유자가 멤버의 폴더 접근 권한을 한 번이라도 정했는지 */
  folderAccessConfigured: boolean;
}

interface FolderNode {
  folderId: number;
  name: string;
  isDefault: boolean;
  ownerUserId: number | null;
  accessible: boolean;
  /** REQ-202 프로젝트 색 번호 (0~7) */
  color?: number;
  /** 쓰레기통에 있는 폴더 (includeDeleted로 받을 때만 true) */
  deleted?: boolean;
}

interface MemberResponse {
  userId: number;
  name: string | null;
  email: string | null;
  profileImageUrl: string | null;
  role: WorkspaceRole;
  folderAccess: FolderAccessScope;
}

interface FolderMemberResponse {
  userId: number;
  name: string;
  email: string;
  profileImageUrl: string | null;
  owner: boolean;
  /** 초대가 아니라 "모든 폴더" 권한으로 들어오는 사람 (폴더에서 내보낼 수 없다) */
  inherited: boolean;
}

export interface FolderInfo {
  folderId: number;
  workspaceId: number;
  name: string;
  isDefault: boolean;
  isOwner: boolean;
  /** REQ-202 프로젝트 색 번호 (0~7) */
  color: number;
}

const UNKNOWN_NAME = '알 수 없는 사용자';

const toAccess = (scope: FolderAccessScope): FolderAccess => (scope === 'ALL' ? 'all' : 'invited');

/** REQ-029 내가 참여 중인 워크스페이스 */
export async function listMyWorkspaces(): Promise<WorkspaceSummary[]> {
  const items = await request<WorkspaceResponse[]>('GET', '/api/workspaces');
  return items.map(({ workspaceId, name, myRole }) => ({ workspaceId, name, isOwner: myRole === 'OWNER' }));
}

/** REQ-031 새 워크스페이스. 만든 사람이 소유자가 된다 */
export async function createWorkspace(name: string): Promise<WorkspaceSummary> {
  const { workspaceId, name: createdName } = await notifyNav(request<WorkspaceResponse>('POST', '/api/workspaces', { name }));
  return { workspaceId, name: createdName };
}

/** REQ-028 멤버만 들어올 수 있다 (아니면 403) */
export async function getWorkspace(workspaceId: number): Promise<WorkspaceDetail> {
  const detail = await request<{
    workspaceId: number;
    name: string;
    description: string | null;
    myRole: WorkspaceRole;
    memberCount: number;
    defaultTemplateId?: number | null;
    folderAccessConfigured?: boolean;
  }>('GET', `/api/workspaces/${workspaceId}`);
  return {
    workspaceId: detail.workspaceId,
    name: detail.name,
    description: detail.description ?? '',
    isOwner: detail.myRole === 'OWNER',
    memberCount: detail.memberCount,
    defaultTemplateId: detail.defaultTemplateId ?? null,
    folderAccessConfigured: detail.folderAccessConfigured ?? false,
  };
}

/** REQ-199 회의록 기본 양식 바꾸기 (워크스페이스 소유자). null이면 서비스 기본 양식 */
export function changeDefaultTemplate(workspaceId: number, templateId: number | null) {
  return request('PUT', `/api/workspaces/${workspaceId}/default-template`, { templateId });
}

/** REQ-202 프로젝트 색 바꾸기 (프로젝트 소유자, 워크스페이스 소유자) */
export function changeFolderColor(folderId: number, color: number) {
  return notifyNav(request('PUT', `/api/folders/${folderId}/color`, { color }));
}

/** REQ-163 워크스페이스 이름, 설명 수정 (소유자). 바뀐 값을 돌려준다 */
export async function updateWorkspace(workspaceId: number, name: string, description: string) {
  const detail = await notifyNav(
    request<{ name: string; description: string | null }>('PATCH', `/api/workspaces/${workspaceId}`, { name, description }),
  );
  return { name: detail.name, description: detail.description ?? '' };
}

/** REQ-030 마지막으로 접속한 워크스페이스 기억 */
export function markLastVisited(workspaceId: number) {
  return request('PUT', `/api/workspaces/${workspaceId}/last-visited`);
}

/** REQ-138 워크스페이스 삭제 (소유자) */
export function deleteWorkspace(workspaceId: number) {
  return notifyNav(request('DELETE', `/api/workspaces/${workspaceId}`));
}

/** REQ-037 내가 들어갈 수 있는 프로젝트 폴더 (기본 폴더가 맨 위). 회의 수는 meeting-service에서 따로 받는다 */
export async function listFolders(workspaceId: number): Promise<Omit<FolderSummary, 'meetingCount'>[]> {
  const nodes = await request<FolderNode[]>('GET', `/api/workspaces/${workspaceId}/folders`);
  return nodes
    .filter(({ accessible }) => accessible)
    .map(({ folderId, name, isDefault, ownerUserId, color }) => ({ folderId, name, isDefault, ownerUserId, color }));
}

/**
 * REQ-037 워크스페이스의 모든 프로젝트 폴더. 들어갈 수 없는 폴더도 accessible=false로 온다 (워크스페이스 화면, 사이드 바).
 * includeDeleted면 삭제된 폴더도 목록에 남긴다. 누르면 폴더 화면이 "삭제된 폴더예요"를 띄운다 (사이드 바, 2026-12-02 피그마 3848:116153)
 */
export async function listAllFolders(
  workspaceId: number,
  includeDeleted = false,
): Promise<Omit<FolderSummary, 'meetingCount'>[]> {
  const query = includeDeleted ? '?includeDeleted=true' : '';
  const nodes = await request<FolderNode[]>('GET', `/api/workspaces/${workspaceId}/folders${query}`);
  return nodes.map(({ folderId, name, isDefault, ownerUserId, color, accessible }) => ({
    folderId,
    name,
    isDefault,
    ownerUserId,
    color,
    accessible,
  }));
}

/** REQ-039~040 새 프로젝트 폴더 */
export function createFolder(workspaceId: number, name: string) {
  return notifyNav(request<FolderNode>('POST', `/api/workspaces/${workspaceId}/folders`, { name }));
}

export function renameFolder(folderId: number, name: string) {
  return notifyNav(request<FolderNode>('PATCH', `/api/folders/${folderId}`, { name }));
}

/** REQ-058 폴더 삭제 (폴더 소유자, 기본 폴더 불가) */
export function deleteFolder(folderId: number) {
  return notifyNav(request('DELETE', `/api/folders/${folderId}`));
}

/** REQ-033 워크스페이스 멤버 (소유자만 볼 수 있다) */
export async function listWorkspaceMembers(workspaceId: number): Promise<WorkspaceMember[]> {
  const members = await request<MemberResponse[]>('GET', `/api/workspaces/${workspaceId}/members`);
  return members.map((member) => ({
    userId: member.userId,
    name: member.name ?? UNKNOWN_NAME,
    email: member.email ?? '',
    profileImageUrl: member.profileImageUrl ?? undefined,
    isOwner: member.role === 'OWNER',
    folderAccess: toAccess(member.folderAccess),
  }));
}

/** REQ-127 이메일로 초대. 받은 사람이 메일의 링크로 수락하면 멤버가 된다 */
export function inviteByEmail(workspaceId: number, email: string) {
  return request('POST', `/api/workspaces/${workspaceId}/invitations`, { email });
}

/**
 * 참여 확인 창의 "멤버 N명 · 프로젝트 폴더 N개"와 멤버 사진 (디자인 InviteAcceptPage_Fix).
 * 백엔드 SCRUM-480이 배포되기 전에는 값이 없어 줄을 숨긴다
 */
export interface InviteWorkspaceSummary {
  memberCount?: number;
  folderCount?: number;
  /** 먼저 들어온 멤버 몇 명 (서버가 최대 4명) */
  memberPreviews: Member[];
}

interface InviteSummaryResponse {
  memberCount?: number | null;
  folderCount?: number | null;
  memberPreviews?: { userId: number; name: string | null; profileImageUrl: string | null }[] | null;
}

function toInviteSummary(response: InviteSummaryResponse): InviteWorkspaceSummary {
  return {
    memberCount: response.memberCount ?? undefined,
    folderCount: response.folderCount ?? undefined,
    memberPreviews: (response.memberPreviews ?? []).map((member) => ({
      userId: member.userId,
      name: member.name ?? '',
      profileImageUrl: member.profileImageUrl ?? undefined,
    })),
  };
}

export interface InvitationInfo {
  workspaceId: number;
  workspaceName: string;
  /** 초대받은 이메일 */
  email: string;
  /** MSG-059 초대한 사람 이름 (찾지 못하면 null) */
  inviterName: string | null;
  /** 로그인한 계정이 초대받은 이메일인지 (다르면 수락할 수 없다) */
  emailMatches: boolean;
  /** 이미 워크스페이스 멤버인지 */
  member: boolean;
  summary: InviteWorkspaceSummary;
}

export interface InvitePreview {
  workspaceName: string;
  inviterName: string | null;
}

/**
 * 로그인 전 초대 첫 화면 (피그마 프론트 InviteLandingPage). 로그인 없이 부른다 (workspace-service, api-gateway SCRUM-351).
 * 쓸 수 없는 초대면 메일 초대는 INVITATION_INVALID, 링크 초대는 INVITE_LINK_INVALID
 */
export function previewInvite(kind: 'invitations' | 'invites', token: string) {
  const base = kind === 'invitations' ? '/api/workspaces/invitations' : '/api/invites';
  return request<InvitePreview>('GET', `${base}/${encodeURIComponent(token)}/preview`);
}

/** REQ-127 초대 메일의 링크를 연 사람에게 보여 줄 정보 */
export async function getInvitation(token: string): Promise<InvitationInfo> {
  const info = await request<Omit<InvitationInfo, 'summary'> & InviteSummaryResponse>(
    'GET',
    `/api/workspaces/invitations/${encodeURIComponent(token)}`,
  );
  return {
    workspaceId: info.workspaceId,
    workspaceName: info.workspaceName,
    email: info.email,
    inviterName: info.inviterName ?? null,
    emailMatches: info.emailMatches,
    member: info.member,
    summary: toInviteSummary(info),
  };
}

/** REQ-127 초대 수락. 승인 없이 바로 멤버가 된다 */
export function acceptInvitation(token: string) {
  return notifyNav(request<WorkspaceResponse>('POST', `/api/workspaces/invitations/${encodeURIComponent(token)}/accept`));
}

export interface PendingInvitation {
  invitationId: number;
  email: string;
  invitedAt: string;
  expiresAt: string;
  /** 유효 기간이 지나 메일 속 링크를 더는 쓸 수 없다 */
  expired: boolean;
}

/** REQ-164 초대 대기 목록 (소유자) */
export function listPendingInvitations(workspaceId: number) {
  return request<PendingInvitation[]>('GET', `/api/workspaces/${workspaceId}/invitations`);
}

/** REQ-164 [다시 보내기] */
export function resendInvitation(workspaceId: number, invitationId: number) {
  return request('POST', `/api/workspaces/${workspaceId}/invitations/${invitationId}/resend`);
}

/** REQ-164 [취소] */
export function cancelInvitation(workspaceId: number, invitationId: number) {
  return request('DELETE', `/api/workspaces/${workspaceId}/invitations/${invitationId}`);
}

/** REQ-034 초대 링크 발급 (소유자). 1일 동안 쓸 수 있고, 새로 발급하면 이전 링크는 무효 */
export async function issueInviteLink(workspaceId: number) {
  const { inviteUrl } = await request<{ inviteUrl: string }>('POST', `/api/workspaces/${workspaceId}/invite-link`);
  return inviteUrl;
}

export interface InviteLinkInfo {
  workspaceId: number;
  workspaceName: string;
  /** MSG-059 링크를 만든 사람 이름 (찾지 못하면 null) */
  inviterName: string | null;
  /** 이미 멤버인지 (PENDING·REJECTED는 승인 단계가 있던 때의 값이다) */
  isMember: boolean;
  summary: InviteWorkspaceSummary;
}

/** REQ-015 초대 링크(/invites/{token})를 연 사람에게 보여 줄 정보 */
export async function getInviteLink(token: string): Promise<InviteLinkInfo> {
  const info = await request<
    { workspaceId: number; workspaceName: string; inviterName: string | null; myStatus: string } & InviteSummaryResponse
  >('GET', `/api/invites/${encodeURIComponent(token)}`);
  return {
    workspaceId: info.workspaceId,
    workspaceName: info.workspaceName,
    inviterName: info.inviterName ?? null,
    isMember: info.myStatus === 'MEMBER',
    summary: toInviteSummary(info),
  };
}

/** REQ-015 초대 링크로 참여. 승인 없이 바로 멤버가 된다 (2026-10-28) */
export function joinByInviteLink(token: string) {
  return notifyNav(request<WorkspaceResponse>('POST', `/api/invites/${encodeURIComponent(token)}/join`));
}

export interface TrashFolder {
  folderId: number;
  name: string;
  deletedAt: string;
  /** 탈퇴 등으로 찾을 수 없으면 null */
  deletedByName: string | null;
  /** 이 시각이 지나면 자동으로 영구 삭제된다 */
  purgeAt: string;
}

/** REQ-143 쓰레기통 (지금은 폴더만). 지운 사람은 자기가 지운 것, 소유자는 전부 본다 */
export function listTrash(workspaceId: number) {
  return request<TrashFolder[]>('GET', `/api/workspaces/${workspaceId}/trash`);
}

/** REQ-143 복구. 그사이 같은 이름 폴더가 생겼으면 FOLDER_NAME_DUPLICATED */
export function restoreTrashFolder(workspaceId: number, folderId: number) {
  return notifyNav(request('POST', `/api/workspaces/${workspaceId}/trash/folders/${folderId}/restore`));
}

/** REQ-143 영구 삭제. 안의 회의·회의록도 지워진다 */
export function purgeTrashFolder(workspaceId: number, folderId: number) {
  return request('DELETE', `/api/workspaces/${workspaceId}/trash/folders/${folderId}`);
}

/** REQ-128 멤버별 폴더 접근 권한 (소유자) */
export function changeFolderAccess(workspaceId: number, userId: number, access: FolderAccess) {
  return request('PUT', `/api/workspaces/${workspaceId}/members/${userId}/folder-access`, {
    folderAccess: access === 'all' ? 'ALL' : 'INVITED',
  });
}

/** REQ-036 워크스페이스에서 제외 (소유자) */
export function removeWorkspaceMember(workspaceId: number, userId: number) {
  return request('DELETE', `/api/workspaces/${workspaceId}/members/${userId}`);
}

/** REQ-129 워크스페이스 소유권 양도 (소유자). 나는 일반 멤버가 된다 */
export function transferWorkspaceOwnership(workspaceId: number, userId: number) {
  return request('PUT', `/api/workspaces/${workspaceId}/owner`, { userId });
}

/** REQ-032 워크스페이스 나가기 (소유자는 OWNER_CANNOT_LEAVE) */
export function leaveWorkspace(workspaceId: number) {
  return notifyNav(request('DELETE', `/api/workspaces/${workspaceId}/members/me`));
}

/** REQ-038 폴더 열기 (최근 방문으로 기록된다) */
export async function getFolder(folderId: number): Promise<FolderInfo> {
  const detail = await request<FolderInfo & { ownerUserId: number | null }>('GET', `/api/folders/${folderId}`);
  return {
    folderId: detail.folderId,
    workspaceId: detail.workspaceId,
    name: detail.name,
    isDefault: detail.isDefault,
    isOwner: detail.isOwner,
    color: detail.color ?? 0,
  };
}

/** REQ-041 폴더 멤버 (소유자, 초대된 멤버, "모든 폴더" 권한으로 들어오는 멤버) */
export async function listFolderMemberDetails(folderId: number): Promise<FolderMember[]> {
  const members = await request<FolderMemberResponse[]>('GET', `/api/folders/${folderId}/members`);
  return members.map((member) => ({
    userId: member.userId,
    name: member.name,
    email: member.email,
    profileImageUrl: member.profileImageUrl ?? undefined,
    isOwner: member.owner,
    isInherited: member.inherited,
  }));
}

/** REQ-061 회의 참석자는 폴더에 들어갈 수 있는 사람 중에서 고른다 */
export async function listFolderMembers(folderId: number): Promise<Member[]> {
  const members = await listFolderMemberDetails(folderId);
  return members.map(({ userId, name, profileImageUrl }) => ({ userId, name, profileImageUrl }));
}

/** REQ-041 폴더에 멤버 초대 (폴더 소유자, 같은 워크스페이스 멤버만) */
export function addFolderMember(folderId: number, userId: number) {
  return request('POST', `/api/folders/${folderId}/members`, { userId });
}

/** REQ-042 폴더에서 제외 (폴더 소유자) */
export function removeFolderMember(folderId: number, userId: number) {
  return request('DELETE', `/api/folders/${folderId}/members/${userId}`);
}

/** REQ-043 폴더 소유권 양도 (폴더 소유자, 초대된 폴더 멤버에게). 나는 폴더 멤버로 남는다 */
export function transferFolderOwnership(folderId: number, userId: number) {
  return request('PUT', `/api/folders/${folderId}/owner`, { userId });
}

/** REQ-139 폴더 나가기 (폴더 소유자는 FOLDER_OWNER_CANNOT_LEAVE) */
export function leaveFolder(folderId: number) {
  return notifyNav(request('DELETE', `/api/folders/${folderId}/members/me`));
}

interface FavoriteResponse {
  type: 'WORKSPACE' | 'FOLDER';
  workspaceId: number;
  workspaceName: string;
  /** 워크스페이스 즐겨찾기면 null */
  folderId: number | null;
  folderName: string | null;
  /** REQ-202 프로젝트 색 번호 (폴더만) */
  folderColor?: number | null;
}

/** REQ-151 홈의 즐겨찾기 (등록한 순) */
export async function listFavorites(): Promise<Favorite[]> {
  const items = await request<FavoriteResponse[]>('GET', '/api/users/me/favorites');
  return items.map(({ workspaceId, workspaceName, folderId, folderName, folderColor }) =>
    folderId === null
      ? { type: 'workspace', workspaceId, workspaceName }
      : { type: 'folder', workspaceId, workspaceName, folderId, folderName: folderName ?? '', folderColor: folderColor ?? undefined },
  );
}

/** REQ-153 즐겨찾기 등록·해제 (여러 번 해도 결과가 같다) */
export function setFavorite(favorite: Pick<Favorite, 'type' | 'workspaceId'> & { folderId?: number }, on: boolean) {
  const path =
    favorite.type === 'folder'
      ? `/api/folders/${favorite.folderId}/favorite`
      : `/api/workspaces/${favorite.workspaceId}/favorite`;
  return request(on ? 'PUT' : 'DELETE', path);
}
