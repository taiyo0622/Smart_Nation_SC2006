import type { Database } from "../src/repositories/Database.js";
import type { ActorContext } from "../src/domain/types.js";

/** Synthetic dependency graph shared by isolated and rollback-only native deletion checks. */
export async function seedDeletionHistory(
  db: Database,
  actors: {
    admin: ActorContext;
    owner: ActorContext;
    parent: ActorContext;
    other: ActorContext;
    former: ActorContext;
    reviewer: ActorContext;
  },
) {
  const { admin, owner, parent, other, former, reviewer } = actors;
  const [centre] = await db.rows<{ centre_id: string }>(
    `INSERT INTO tuition_centres(owner_account_id,name,address,postal_code,latitude,longitude,offering_source,is_public,published_at) VALUES($1,'Deletion test centre','Synthetic test address','238801',1.3,103.8,'SYNTHETIC',true,now()) RETURNING centre_id`,
    [owner.account.account_id],
  );
  const centreId = centre!.centre_id;
  const profile = JSON.stringify({
    name: "Deletion test centre",
    contactEmail: former.account.contact_email,
    address: "Synthetic test address",
  });
  const [historic] = await db.rows<{ registration_id: string }>(
    `INSERT INTO centre_registrations(centre_id,applicant_account_id,initiated_by_account_id,application_type,submitted_profile,representative_name,authority_evidence,status,version,decided_by_account_id,decided_at,decision_reason) VALUES($1,$2,$2,'NEW_CENTRE',$3,'Former representative','Private authority evidence','APPROVED',1,$4,now(),'Authority checked') RETURNING registration_id`,
    [centreId, former.account.account_id, profile, reviewer.account.account_id],
  );
  const [approved] = await db.rows<{ registration_id: string }>(
    `INSERT INTO centre_registrations(centre_id,applicant_account_id,initiated_by_account_id,application_type,submitted_profile,representative_name,authority_evidence,status,version,previous_registration_id,decided_by_account_id,decided_at,decision_reason) VALUES($1,$2,$3,'OWNERSHIP_TRANSFER',$4,'Current representative','Current authority','APPROVED',2,$5,$6,now(),'Transferred authority checked') RETURNING registration_id`,
    [
      centreId,
      owner.account.account_id,
      former.account.account_id,
      profile,
      historic!.registration_id,
      reviewer.account.account_id,
    ],
  );
  await db.rows(
    "UPDATE tuition_centres SET current_approved_registration_id=$2 WHERE centre_id=$1",
    [centreId, approved!.registration_id],
  );
  const [pending] = await db.rows<{ registration_id: string }>(
    `INSERT INTO centre_registrations(centre_id,applicant_account_id,initiated_by_account_id,application_type,submitted_profile,representative_name,authority_evidence,status,version,previous_registration_id,expected_owner_account_id) VALUES($1,$2,$3,'OWNERSHIP_TRANSFER',$4,'Former representative','Private pending evidence','PENDING',3,$5,$6) RETURNING registration_id`,
    [
      centreId,
      former.account.account_id,
      admin.account.account_id,
      profile,
      approved!.registration_id,
      owner.account.account_id,
    ],
  );
  await db.rows(
    "INSERT INTO centre_drafts(centre_id,editor_account_id,profile_data) VALUES($1,$2,'{}')",
    [centreId, former.account.account_id],
  );
  const [privateParent] = await db.rows<{ parent_id: string }>(
    "SELECT parent_id FROM parents WHERE account_id=$1",
    [parent.account.account_id],
  );
  const [child] = await db.rows<{ child_id: string }>(
    "INSERT INTO child_profiles(parent_id,name,level,subjects) VALUES($1,'Private child','P3','{MATHEMATICS}') RETURNING child_id",
    [privateParent!.parent_id],
  );
  const [prefs] = await db.rows<{ preferences_id: string }>(
    "INSERT INTO search_preferences(child_id,subject,budget,preferred_regions,comparison_modes,ranking_priorities,budget_unit) VALUES($1,'MATHEMATICS',50,'{CENTRAL}','{PUBLIC_TRANSPORT,CAR}','{MONTHLY_FEE}','HOURLY') RETURNING preferences_id",
    [child!.child_id],
  );
  await db.rows(
    "INSERT INTO availability_slots(preferences_id,day,start_time,end_time) VALUES($1,'MONDAY','15:00','18:00')",
    [prefs!.preferences_id],
  );
  const [entry] = await db.rows<{ entry_id: string }>(
    "INSERT INTO shortlist_entries(shortlist_id,centre_id) SELECT shortlist_id,$2 FROM shortlists WHERE parent_id=$1 RETURNING entry_id",
    [privateParent!.parent_id, centreId],
  );
  await db.rows(
    "INSERT INTO shortlist_entry_children(entry_id,child_id) VALUES($1,$2)",
    [entry!.entry_id, child!.child_id],
  );
  const [conversation] = await db.rows<{ conversation_id: string }>(
    "INSERT INTO conversations(parent_id,centre_id) VALUES($1,$2) RETURNING conversation_id",
    [privateParent!.parent_id, centreId],
  );
  await db.rows(
    "INSERT INTO messages(conversation_id,sender_account_id,body,client_send_key) VALUES($1,$2,'Preserved parent question','private-parent-key'),($1,$3,'Preserved centre answer','centre-answer-key')",
    [
      conversation!.conversation_id,
      parent.account.account_id,
      owner.account.account_id,
    ],
  );
  const [otherConversation] = await db.rows<{ conversation_id: string }>(
    "INSERT INTO conversations(parent_id,centre_id) SELECT parent_id,$2 FROM parents WHERE account_id=$1 RETURNING conversation_id",
    [other.account.account_id, centreId],
  );
  await db.rows(
    "INSERT INTO messages(conversation_id,sender_account_id,body,client_send_key) VALUES($1,$2,'Preserved former representative answer','former-answer-key')",
    [otherConversation!.conversation_id, former.account.account_id],
  );
  const [audit] = await db.rows<{ audit_id: string }>(
    "INSERT INTO audit_logs(actor_account_id,target_type,target_id,action,changed_metadata) VALUES($1,'ACCOUNT',$1,'ACCOUNT_UPDATED',$2) RETURNING audit_id",
    [
      parent.account.account_id,
      JSON.stringify({
        contactEmail: parent.account.contact_email,
        displayName: parent.account.display_name,
      }),
    ],
  );
  await db.rows(
    "INSERT INTO audit_logs(actor_account_id,target_type,target_id,action,changed_metadata,reason) VALUES($1,'REGISTRATION',$2,'REGISTRATION_APPROVED',$3,'Authority checked')",
    [
      reviewer.account.account_id,
      historic!.registration_id,
      JSON.stringify({
        applicantId: former.account.account_id,
        contactEmail: former.account.contact_email,
      }),
    ],
  );
  return {
    centreId,
    historyId: historic!.registration_id,
    approvedId: approved!.registration_id,
    pendingId: pending!.registration_id,
    parentId: privateParent!.parent_id,
    childId: child!.child_id,
    preferencesId: prefs!.preferences_id,
    entryId: entry!.entry_id,
    conversationId: conversation!.conversation_id,
    otherConversationId: otherConversation!.conversation_id,
    auditId: audit!.audit_id,
  };
}
