export function friendshipAction(profile, action) {
  const status = profile.friendStatus || "none";
  if (action === "send" && status === "none" && profile.id)
    return {
      event: "friends:request:send",
      payload: { targetUserId: profile.id },
      status: "pending_sent",
    };
  if (action === "remove" && status === "friends" && profile.id)
    return { event: "friends:remove", payload: { odlerId: profile.id }, status: "none" };
  if (!profile.friendRequestId) return null;
  if (action === "accept" && status === "pending_received")
    return {
      event: "friends:request:accept",
      payload: { requestId: profile.friendRequestId },
      status: "friends",
    };
  if (action === "reject" && status === "pending_received")
    return {
      event: "friends:request:reject",
      payload: { requestId: profile.friendRequestId },
      status: "none",
    };
  if (action === "cancel" && status === "pending_sent")
    return {
      event: "friends:request:cancel",
      payload: { requestId: profile.friendRequestId },
      status: "none",
    };
  return null;
}

export function friendshipPresentation(status) {
  return {
    friends: { label: "Друг", icon: "userCheck" },
    pending_sent: { label: "Заявка отправлена", icon: "clock" },
    pending_received: { label: "Входящая заявка", icon: "userPlus" },
    blocked: { label: "Игрок заблокирован", icon: "lock" },
    blocked_by: { label: "Дружба недоступна", icon: "lock" },
  }[status] || { label: "Добавить в друзья", icon: "userPlus" };
}
