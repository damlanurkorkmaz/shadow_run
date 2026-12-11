"""Fills the App Store page from store/: texts, category, age rating, screenshots and app previews.

Runs on Codemagic (workflow "ios-store-listing") with the App Store Connect API key of the
GunNotuASC integration, which Codemagic provides as APP_STORE_CONNECT_ISSUER_ID,
APP_STORE_CONNECT_KEY_IDENTIFIER and APP_STORE_CONNECT_PRIVATE_KEY.

Safe to run again: texts are overwritten and each screenshot/preview set is replaced.
Every step is tried even if an earlier one fails; the run fails at the end if anything did.
"""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import jwt
import requests

ROOT = Path(__file__).resolve().parents[2]
STORE = ROOT / 'store'
API = 'https://api.appstoreconnect.apple.com/v1'
CFG = json.loads((STORE / 'listing.json').read_text(encoding='utf-8'))

# store/<lang>/<size>/NN.png → the API's display types; the first type Apple accepts is used
SCREEN_TYPES = {'6.9': ['APP_IPHONE_67', 'APP_IPHONE_69'], '6.3': ['APP_IPHONE_61']}
PREVIEW_TYPES = ['IPHONE_67', 'IPHONE_61']
FOLDER = {'tr': 'tr', 'en-US': 'en'}

problems = []
uploaded = []  # (kind, id, label) to check once Apple has processed them
_token = {'value': None, 'at': 0}


def token():
    if time.time() - _token['at'] > 600:
        key = os.environ['APP_STORE_CONNECT_PRIVATE_KEY']
        now = int(time.time())
        _token['value'] = jwt.encode(
            {'iss': os.environ['APP_STORE_CONNECT_ISSUER_ID'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
            key,
            algorithm='ES256',
            headers={'kid': os.environ['APP_STORE_CONNECT_KEY_IDENTIFIER'], 'typ': 'JWT'},
        )
        _token['at'] = time.time()
    return _token['value']


def call(method, path, body=None, params=None):
    url = path if path.startswith('http') else API + path
    for attempt in range(4):
        r = requests.request(method, url, json=body, params=params, timeout=120,
                             headers={'Authorization': f'Bearer {token()}', 'Content-Type': 'application/json'})
        if r.status_code in (429, 500, 502, 503, 504) and attempt < 3:
            time.sleep(3 * (attempt + 1))
            continue
        if r.status_code >= 400:
            raise RuntimeError(f'{method} {path} → {r.status_code}: {r.text[:800]}')
        return r.json() if r.content else {}


def step(title):
    def wrap(fn):
        def run(*a, **k):
            print(f'\n== {title}', flush=True)
            try:
                return fn(*a, **k)
            except Exception as e:  # keep going, report at the end
                print(f'   !! {e}', flush=True)
                problems.append(f'{title}: {e}')
        return run
    return wrap


def rel(kind, id_):
    return {'data': {'type': kind, 'id': id_}}


EDITABLE = {'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED',
            'INVALID_BINARY', 'WAITING_FOR_REVIEW_REJECTED', 'DEVELOPER_ACTION_NEEDED'}


def find_app():
    apps = call('GET', '/apps', params={'filter[bundleId]': CFG['bundleId']})['data']
    if not apps:
        raise SystemExit(f"No app with bundle id {CFG['bundleId']} in App Store Connect")
    app = apps[0]
    print(f"app {app['id']} · primary language {app['attributes'].get('primaryLocale')}")
    return app


def editable_app_info(app_id):
    infos = call('GET', f'/apps/{app_id}/appInfos')['data']
    for i in infos:
        state = i['attributes'].get('state') or i['attributes'].get('appStoreState')
        if state != 'READY_FOR_DISTRIBUTION':
            return i
    return infos[0]


def editable_version(app_id):
    versions = call('GET', f'/apps/{app_id}/appStoreVersions', params={'filter[platform]': 'IOS', 'limit': 20})['data']
    for v in versions:
        state = v['attributes'].get('appVersionState') or v['attributes'].get('appStoreState')
        if state in EDITABLE or state in ('PREPARE_FOR_SUBMISSION', None):
            print(f"version {v['attributes']['versionString']} ({state})")
            return v
    print('no editable version, creating', CFG['version'])
    return call('POST', '/appStoreVersions', {'data': {
        'type': 'appStoreVersions',
        'attributes': {'platform': 'IOS', 'versionString': CFG['version']},
        'relationships': {'app': rel('apps', app_id)},
    }})['data']


@step('Content rights')
def content_rights(app):
    call('PATCH', f"/apps/{app['id']}", {'data': {'type': 'apps', 'id': app['id'],
                                                  'attributes': {'contentRightsDeclaration': 'DOES_NOT_USE_THIRD_PARTY_CONTENT'}}})
    print('   does not use third-party content')


@step('Category')
def categories(info):
    c = CFG['categories']
    call('PATCH', f"/appInfos/{info['id']}", {'data': {'type': 'appInfos', 'id': info['id'], 'relationships': {
        'primaryCategory': rel('appCategories', c['primary']),
        'primarySubcategoryOne': rel('appCategories', c['sub1']),
        'primarySubcategoryTwo': rel('appCategories', c['sub2']),
    }}})
    print(f"   {c['primary']} · {c['sub1']} · {c['sub2']}")


@step('Name, subtitle, privacy policy')
def app_info_texts(info):
    have = {l['attributes']['locale']: l for l in call('GET', f"/appInfos/{info['id']}/appInfoLocalizations")['data']}
    for locale, t in CFG['locales'].items():
        attrs = {'name': t['name'], 'subtitle': t['subtitle'], 'privacyPolicyUrl': t['privacyPolicyUrl']}
        try:
            if locale in have:
                call('PATCH', f"/appInfoLocalizations/{have[locale]['id']}",
                     {'data': {'type': 'appInfoLocalizations', 'id': have[locale]['id'], 'attributes': attrs}})
            else:
                call('POST', '/appInfoLocalizations', {'data': {'type': 'appInfoLocalizations',
                     'attributes': {'locale': locale, **attrs}, 'relationships': {'appInfo': rel('appInfos', info['id'])}}})
            print(f"   {locale}: {t['name']} · {t['subtitle']}")
        except Exception as e:
            print(f'   !! {locale}: {e}')
            problems.append(f'Name {locale}: {e}')


@step('Age rating')
def age_rating(info):
    decl = call('GET', f"/appInfos/{info['id']}/ageRatingDeclaration")['data']
    current = decl['attributes']
    enum_none = ['alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'matureOrSuggestiveThemes',
                 'medicalOrTreatmentInformation', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity',
                 'sexualContentOrNudity', 'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic',
                 'gunsOrOtherWeapons']
    bool_false = ['gambling', 'unrestrictedWebAccess', 'lootBox', 'advertising', 'ageAssurance',
                  'healthOrWellnessTopics', 'parentalControls', 'sharedLocation',
                  'datingAndRelationships']
    want = {k: 'NONE' for k in enum_none}
    want.update({k: False for k in bool_false})
    want.update({'horrorOrFearThemes': 'INFREQUENT_OR_MILD', 'violenceCartoonOrFantasy': 'INFREQUENT_OR_MILD',
                 # nicknames and voice chat between players count as user-generated content
                 'messagingAndChat': True, 'userGeneratedContent': True})
    want = {k: v for k, v in want.items() if k in current}
    unknown = [k for k, v in current.items() if v is None and k not in want
               and k not in ('kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride',
                             'developerAgeRatingInfoUrl', 'seventeenPlus')]
    try:
        call('PATCH', f"/ageRatingDeclarations/{decl['id']}",
             {'data': {'type': 'ageRatingDeclarations', 'id': decl['id'], 'attributes': want}})
    except Exception:
        for k, v in want.items():  # find out which answer Apple refuses, keep the rest
            try:
                call('PATCH', f"/ageRatingDeclarations/{decl['id']}",
                     {'data': {'type': 'ageRatingDeclarations', 'id': decl['id'], 'attributes': {k: v}}})
            except Exception as e:
                problems.append(f'Age rating {k}: {e}')
    print('   answered:', ', '.join(f'{k}={v}' for k, v in want.items()))
    if unknown:
        print('   left for you (new questions):', ', '.join(unknown))
        problems.append('Age rating: unanswered new questions ' + ', '.join(unknown))


@step('Copyright')
def copyright_(version):
    call('PATCH', f"/appStoreVersions/{version['id']}", {'data': {'type': 'appStoreVersions', 'id': version['id'],
                                                                  'attributes': {'copyright': CFG['copyright']}}})
    print('  ', CFG['copyright'])


def version_localizations(version):
    have = {l['attributes']['locale']: l for l in call('GET', f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations")['data']}
    out = {}
    for locale, t in CFG['locales'].items():
        attrs = {'description': t['description'], 'keywords': t['keywords'],
                 'promotionalText': t['promotionalText'], 'supportUrl': t['supportUrl']}
        try:
            if locale in have:
                loc = call('PATCH', f"/appStoreVersionLocalizations/{have[locale]['id']}",
                           {'data': {'type': 'appStoreVersionLocalizations', 'id': have[locale]['id'], 'attributes': attrs}})['data']
            else:
                loc = call('POST', '/appStoreVersionLocalizations', {'data': {'type': 'appStoreVersionLocalizations',
                           'attributes': {'locale': locale, **attrs},
                           'relationships': {'appStoreVersion': rel('appStoreVersions', version['id'])}}})['data']
            out[locale] = loc
            print(f'   {locale}: description, keywords, promotional text, support URL')
        except Exception as e:
            print(f'   !! {locale}: {e}')
            problems.append(f'Texts {locale}: {e}')
    return out


def upload_file(kind, set_kind, set_id, path, extra=None):
    data = path.read_bytes()
    created = call('POST', f'/{kind}', {'data': {'type': kind,
                   'attributes': {'fileName': path.name, 'fileSize': len(data), **({} if extra is None else extra.get('create', {}))},
                   'relationships': {set_kind[:-1] if set_kind.endswith('s') else set_kind: rel(set_kind, set_id)}}})['data']
    for op in created['attributes']['uploadOperations']:
        chunk = data[op['offset']: op['offset'] + op['length']]
        headers = {h['name']: h['value'] for h in op.get('requestHeaders', [])}
        r = requests.request(op['method'], op['url'], data=chunk, headers=headers, timeout=300)
        if r.status_code >= 400:
            raise RuntimeError(f'upload {path.name} → {r.status_code} {r.text[:300]}')
    attrs = {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}
    if extra:
        attrs.update(extra.get('commit', {}))
    call('PATCH', f"/{kind}/{created['id']}", {'data': {'type': kind, 'id': created['id'], 'attributes': attrs}})
    uploaded.append((kind, created['id'], path.name))
    return created['id']


def fresh_set(loc_id, list_path, set_kind, type_attr, type_value):
    sets = call('GET', f'/appStoreVersionLocalizations/{loc_id}/{list_path}')['data']
    for s in sets:
        if s['attributes'][type_attr] == type_value:
            return s['id']
    return call('POST', f'/{set_kind}', {'data': {'type': set_kind, 'attributes': {type_attr: type_value},
                'relationships': {'appStoreVersionLocalization': rel('appStoreVersionLocalizations', loc_id)}}})['data']['id']


@step('Screenshots')
def screenshots(locs):
    for locale, loc in locs.items():
        for size, types in SCREEN_TYPES.items():
            files = sorted((STORE / FOLDER[locale] / size).glob('*.png'))
            if not files:
                continue
            done = False
            for display in types:
                try:
                    set_id = fresh_set(loc['id'], 'appScreenshotSets', 'appScreenshotSets', 'screenshotDisplayType', display)
                    for old in call('GET', f'/appScreenshotSets/{set_id}/appScreenshots')['data']:
                        call('DELETE', f"/appScreenshots/{old['id']}")
                    for f in files:
                        upload_file('appScreenshots', 'appScreenshotSets', set_id, f)
                    print(f'   {locale} {size}" → {display}: {len(files)} images')
                    done = True
                    break
                except Exception as e:
                    print(f'   {locale} {size}" → {display} refused: {e}')
            if not done:
                problems.append(f'Screenshots {locale} {size}": no display type accepted')


@step('App previews')
def previews(locs):
    for locale, loc in locs.items():
        lang = FOLDER[locale]
        video = STORE / lang / f'app_preview_{lang}.mp4'
        for ptype in PREVIEW_TYPES:
            try:
                set_id = fresh_set(loc['id'], 'appPreviewSets', 'appPreviewSets', 'previewType', ptype)
                for old in call('GET', f'/appPreviewSets/{set_id}/appPreviews')['data']:
                    call('DELETE', f"/appPreviews/{old['id']}")
                upload_file('appPreviews', 'appPreviewSets', set_id, video, extra={
                    'create': {'mimeType': 'video/mp4'},
                    'commit': {'previewFrameTimeCode': CFG['previewPosterTime']},
                })
                print(f'   {locale} {ptype}: {video.name} (poster frame {CFG["previewPosterTime"]})')
            except Exception as e:
                print(f'   !! {locale} {ptype}: {e}')
                problems.append(f'Preview {locale} {ptype}: {e}')


@step('Apple processing check')
def check_processing():
    pending = list(uploaded)
    deadline = time.time() + 600
    while pending and time.time() < deadline:
        time.sleep(15)
        still = []
        for kind, id_, label in pending:
            a = call('GET', f'/{kind}/{id_}')['data']['attributes']
            st = (a.get('assetDeliveryState') or {}).get('state')
            if kind == 'appPreviews' and st == 'COMPLETE':
                st = (a.get('videoDeliveryState') or {}).get('state') or st
            if st in ('FAILED',):
                errs = (a.get('assetDeliveryState') or {}).get('errors') or (a.get('videoDeliveryState') or {}).get('errors')
                problems.append(f'{label}: Apple rejected it: {errs}')
                print(f'   !! {label}: {errs}')
            elif st in ('COMPLETE',):
                pass
            else:
                still.append((kind, id_, label))
        pending = still
    ok = len(uploaded) - len(pending) - sum(1 for p in problems if 'Apple rejected' in p)
    print(f'   {ok} of {len(uploaded)} files processed by Apple; {len(pending)} still processing')


@step('App Review information')
def review(version):
    r = CFG['review']
    attrs = {'contactFirstName': r['firstName'], 'contactLastName': r['lastName'], 'contactEmail': r['email'],
             'demoAccountRequired': False, 'notes': r['notes']}
    try:
        detail = call('GET', f"/appStoreVersions/{version['id']}/appStoreReviewDetail")['data']
    except Exception:
        detail = None
    if detail:
        call('PATCH', f"/appStoreReviewDetails/{detail['id']}",
             {'data': {'type': 'appStoreReviewDetails', 'id': detail['id'], 'attributes': attrs}})
    else:
        call('POST', '/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
             'relationships': {'appStoreVersion': rel('appStoreVersions', version['id'])}}})
    print('   contact and notes set (add your phone number in App Store Connect)')


def check_key():
    need = ['APP_STORE_CONNECT_ISSUER_ID', 'APP_STORE_CONNECT_KEY_IDENTIFIER', 'APP_STORE_CONNECT_PRIVATE_KEY']
    missing = [n for n in need if not os.environ.get(n)]
    if missing:
        seen = sorted(k for k in os.environ if 'APP_STORE' in k or 'ASC' in k)
        raise SystemExit(f'App Store Connect key missing: {missing}. Variables present: {seen}')


def main():
    check_key()
    app = find_app()
    info = editable_app_info(app['id'])
    version = editable_version(app['id'])
    content_rights(app)
    categories(info)
    app_info_texts(info)
    age_rating(info)
    copyright_(version)
    print('\n== Description, keywords, promotional text, support URL')
    locs = version_localizations(version)
    screenshots(locs)
    previews(locs)
    review(version)
    check_processing()
    print('\n== Done')
    if problems:
        print('Needs a look:')
        for p in problems:
            print(' -', p)
        sys.exit(1)


if __name__ == '__main__':
    main()
