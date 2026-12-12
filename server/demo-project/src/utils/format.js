export function formatName(user) {
  const spare = user.id;
  return user.name.charAt(0).toUpperCase() + user.name.slice(1);
}
