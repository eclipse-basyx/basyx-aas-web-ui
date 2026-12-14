// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export async function upsertDescriptor (
  isCreate: boolean,
  postAction: () => Promise<boolean>,
  putAction: () => Promise<boolean>,
): Promise<boolean> {
  return isCreate
    ? (await postAction()) || (await putAction())
    : (await putAction()) || (await postAction())
}
