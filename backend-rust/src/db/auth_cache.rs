//! Bounded process-local TTL caches for authentication and authorization
//! lookups.
//!
//! These caches remove the repeated Clerk/company/RBAC resolution queries that
//! otherwise run on every authenticated request. They are disabled under
//! `cfg(test)` and when `PARETO_DISABLE_AUTH_CACHE=1` so tests and operational
//! escape hatches always see fresh database state.

use std::{
    collections::HashMap,
    env,
    hash::Hash,
    sync::{OnceLock, RwLock},
    time::{Duration, Instant},
};

use serde_json::Value;

pub(crate) const AUTH_CACHE_TTL: Duration = Duration::from_secs(30);
pub(crate) const AUTH_CACHE_MAX_ENTRIES: usize = 2048;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct CachedUser {
    pub id: String,
    pub email: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct CachedCompany {
    pub id: i64,
    pub slug: String,
}

struct Entry<T> {
    value: T,
    expires_at: Instant,
}

struct Cache {
    users_by_subject: RwLock<HashMap<String, Entry<CachedUser>>>,
    user_emails: RwLock<HashMap<String, Entry<Option<String>>>>,
    companies: RwLock<HashMap<(String, Option<String>), Entry<CachedCompany>>>,
    access: RwLock<HashMap<(i64, String), Entry<Value>>>,
}

static CACHE: OnceLock<Cache> = OnceLock::new();

fn cache() -> &'static Cache {
    CACHE.get_or_init(|| Cache {
        users_by_subject: RwLock::new(HashMap::new()),
        user_emails: RwLock::new(HashMap::new()),
        companies: RwLock::new(HashMap::new()),
        access: RwLock::new(HashMap::new()),
    })
}

fn read<T>(lock: &RwLock<T>) -> std::sync::RwLockReadGuard<'_, T> {
    lock.read().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn write<T>(lock: &RwLock<T>) -> std::sync::RwLockWriteGuard<'_, T> {
    lock.write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Whether process-local auth caches may be read and written.
pub(crate) fn enabled() -> bool {
    if cfg!(test) {
        return false;
    }
    !matches!(
        env::var("PARETO_DISABLE_AUTH_CACHE")
            .ok()
            .map(|value| value.trim().to_ascii_lowercase())
            .as_deref(),
        Some("1" | "true" | "yes")
    )
}

fn insert_entry<K, T>(map: &mut HashMap<K, Entry<T>>, key: K, value: T, now: Instant)
where
    K: Eq + Hash + Clone,
{
    map.retain(|_, entry| entry.expires_at > now);
    while map.len() >= AUTH_CACHE_MAX_ENTRIES {
        let oldest = map
            .iter()
            .min_by_key(|(_, entry)| entry.expires_at)
            .map(|(key, _)| key.clone());
        match oldest {
            Some(key) => {
                map.remove(&key);
            }
            None => break,
        }
    }
    map.insert(
        key,
        Entry {
            value,
            expires_at: now + AUTH_CACHE_TTL,
        },
    );
}

fn get_entry<'a, K, T>(map: &'a HashMap<K, Entry<T>>, key: &K, now: Instant) -> Option<&'a T>
where
    K: Eq + Hash,
{
    map.get(key)
        .filter(|entry| entry.expires_at > now)
        .map(|entry| &entry.value)
}

pub(crate) fn get_user(subject: &str) -> Option<CachedUser> {
    if !enabled() {
        return None;
    }
    let cache = cache();
    let map = read(&cache.users_by_subject);
    get_entry(&map, &subject.to_owned(), Instant::now()).cloned()
}

pub(crate) fn put_user(subject: &str, user: CachedUser) {
    if !enabled() {
        return;
    }
    let cache = cache();
    let now = Instant::now();
    let email = user.email.clone();
    let user_id = user.id.clone();
    {
        let mut map = write(&cache.users_by_subject);
        insert_entry(&mut map, subject.to_owned(), user, now);
    }
    {
        let mut map = write(&cache.user_emails);
        insert_entry(&mut map, user_id, email, now);
    }
}

pub(crate) fn get_user_email(user_id: &str) -> Option<Option<String>> {
    if !enabled() {
        return None;
    }
    let cache = cache();
    let map = read(&cache.user_emails);
    get_entry(&map, &user_id.to_owned(), Instant::now()).cloned()
}

pub(crate) fn put_user_email(user_id: &str, email: Option<String>) {
    if !enabled() {
        return;
    }
    let cache = cache();
    let mut map = write(&cache.user_emails);
    insert_entry(&mut map, user_id.to_owned(), email, Instant::now());
}

pub(crate) fn get_company(user_id: &str, slug: Option<&str>) -> Option<CachedCompany> {
    if !enabled() {
        return None;
    }
    let key = (user_id.to_owned(), slug.map(str::to_owned));
    let cache = cache();
    let map = read(&cache.companies);
    get_entry(&map, &key, Instant::now()).cloned()
}

pub(crate) fn put_company(user_id: &str, slug: Option<&str>, company: CachedCompany) {
    if !enabled() {
        return;
    }
    let key = (user_id.to_owned(), slug.map(str::to_owned));
    let cache = cache();
    let mut map = write(&cache.companies);
    insert_entry(&mut map, key, company, Instant::now());
}

pub(crate) fn get_access(company_id: i64, user_id: &str) -> Option<Value> {
    if !enabled() {
        return None;
    }
    let key = (company_id, user_id.to_owned());
    let cache = cache();
    let map = read(&cache.access);
    get_entry(&map, &key, Instant::now()).cloned()
}

pub(crate) fn put_access(company_id: i64, user_id: &str, value: Value) {
    if !enabled() {
        return;
    }
    let key = (company_id, user_id.to_owned());
    let cache = cache();
    let mut map = write(&cache.access);
    insert_entry(&mut map, key, value, Instant::now());
}

/// Drops every cached company/access record for `company_id`.
#[allow(dead_code)]
pub(crate) fn invalidate_company(company_id: i64) {
    let cache = cache();
    {
        let mut companies = write(&cache.companies);
        companies.retain(|_, entry| entry.value.id != company_id);
    }
    {
        let mut access = write(&cache.access);
        access.retain(|(cached_company_id, _), _| *cached_company_id != company_id);
    }
}

/// Drops every cached company/access/identity record for `user_id`.
#[allow(dead_code)]
pub(crate) fn invalidate_user(user_id: &str) {
    let cache = cache();
    {
        let mut users = write(&cache.users_by_subject);
        users.retain(|_, entry| entry.value.id != user_id);
    }
    {
        let mut emails = write(&cache.user_emails);
        emails.remove(user_id);
    }
    {
        let mut companies = write(&cache.companies);
        companies.retain(|(cached_user_id, _), _| cached_user_id != user_id);
    }
    {
        let mut access = write(&cache.access);
        access.retain(|(_, cached_user_id), _| cached_user_id != user_id);
    }
}

/// Clears every cache entry. Intended for administrative resets and tests.
#[allow(dead_code)]
pub(crate) fn clear() {
    let cache = cache();
    write(&cache.users_by_subject).clear();
    write(&cache.user_emails).clear();
    write(&cache.companies).clear();
    write(&cache.access).clear();
}
