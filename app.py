from flask import Flask, render_template, request, jsonify
import os
import json
import re
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")


def extract_video_id(url: str) -> str | None:
    patterns = [
        r"(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)",
        r"youtube\.com\/embed\/([^&\n?#]+)",
        r"youtube\.com\/v\/([^&\n?#]+)",
        r"youtube\.com\/shorts\/([^&\n?#]+)",
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    if re.match(r"^[a-zA-Z0-9_-]{11}$", url.strip()):
        return url.strip()
    return None


def get_video_info(youtube, video_id: str) -> dict | None:
    response = youtube.videos().list(
        part="snippet,statistics", id=video_id
    ).execute()

    if not response.get("items"):
        return None

    item = response["items"][0]
    snippet = item["snippet"]
    stats = item["statistics"]

    thumbnails = snippet.get("thumbnails", {})
    thumb = (
        thumbnails.get("maxres")
        or thumbnails.get("high")
        or thumbnails.get("medium")
        or thumbnails.get("default")
        or {}
    )

    return {
        "title": snippet["title"],
        "channel": snippet["channelTitle"],
        "published_at": snippet["publishedAt"],
        "thumbnail": thumb.get("url", ""),
        "view_count": int(stats.get("viewCount", 0)),
        "like_count": int(stats.get("likeCount", 0)),
        "comment_count": int(stats.get("commentCount", 0)),
    }


def get_comments(youtube, video_id: str, max_comments: int = 200) -> list:
    comments = []
    next_page_token = None

    while len(comments) < max_comments:
        response = youtube.commentThreads().list(
            part="snippet",
            videoId=video_id,
            maxResults=min(100, max_comments - len(comments)),
            pageToken=next_page_token,
            order="relevance",
            textFormat="plainText",
        ).execute()

        for item in response.get("items", []):
            c = item["snippet"]["topLevelComment"]["snippet"]
            comments.append(
                {
                    "text": c.get("textDisplay", ""),
                    "author": c.get("authorDisplayName", "익명"),
                    "like_count": int(c.get("likeCount", 0)),
                    "published_at": c.get("publishedAt", ""),
                    "reply_count": int(item["snippet"].get("totalReplyCount", 0)),
                }
            )

        next_page_token = response.get("nextPageToken")
        if not next_page_token:
            break

    return comments[:max_comments]


def analyze_with_openai(client: OpenAI, comments: list, video_info: dict) -> dict:
    comments_text = "\n".join(
        [
            f"[댓글{i+1}] 👍{c['like_count']} | {c['text'][:400]}"
            for i, c in enumerate(comments[:150])
        ]
    )

    system_prompt = (
        "당신은 YouTube 댓글 분석 AI 전문가입니다. "
        "주어진 댓글들을 심층 분석하여 크리에이터와 마케터에게 유용한 인사이트를 제공합니다. "
        "반드시 유효한 JSON 형식으로만 응답하세요."
    )

    user_prompt = f"""다음 YouTube 영상의 댓글을 종합적으로 분석해주세요.

📺 영상 정보:
- 제목: {video_info['title']}
- 채널: {video_info['channel']}
- 조회수: {video_info['view_count']:,}
- 좋아요: {video_info['like_count']:,}
- 전체 댓글 수: {video_info['comment_count']:,}
- 분석 댓글 수: {len(comments)}개

💬 댓글 목록:
{comments_text}

다음 JSON 스키마로 분석 결과를 반환하세요:
{{
  "sentiment": {{
    "positive": <긍정 댓글 수>,
    "negative": <부정 댓글 수>,
    "neutral": <중립 댓글 수>
  }},
  "overall_score": <전반적 감성 점수 0-100, 50이 중립>,
  "keywords": [
    {{"word": "<키워드>", "count": <언급 횟수>, "sentiment": "positive|negative|neutral"}}
  ],
  "content_themes": [
    {{"theme": "<주제 이름>", "count": <관련 댓글 수>, "description": "<한 줄 설명>", "sentiment": "positive|negative|neutral"}}
  ],
  "insights": [
    "<핵심 인사이트 (구체적이고 실행 가능한 내용)>"
  ],
  "audience_persona": {{
    "description": "<시청자 특성 종합 설명>",
    "interests": ["<관심사1>", "<관심사2>", "<관심사3>"],
    "tone": "<댓글 톤/분위기>",
    "engagement_level": "high|medium|low"
  }},
  "top_requests": [
    {{"request": "<시청자 요청/피드백>", "frequency": "<언급 빈도 설명>"}}
  ],
  "summary": "<전반적인 댓글 분석 요약 4-5문장>",
  "creator_advice": [
    {{"title": "<조언 제목>", "content": "<구체적인 조언>", "priority": "high|medium|low"}}
  ],
  "highlight_comments": [
    {{"text": "<주목할 댓글>", "sentiment": "positive|negative|neutral", "reason": "<선택 이유>", "likes": <좋아요 수>}}
  ],
  "content_improvement": "<콘텐츠 개선을 위한 종합 제안>"
}}

요구사항:
- keywords: 최소 12개
- content_themes: 최소 5개
- insights: 정확히 5개
- top_requests: 최소 3개
- creator_advice: 정확히 3개 (우선순위 high → low 순 정렬)
- highlight_comments: 정확히 5개
- 모든 내용을 한국어로 작성"""

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
        max_tokens=4000,
    )

    return json.loads(response.choices[0].message.content)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json() or {}
    url = data.get("url", "").strip()

    if not url:
        return jsonify({"error": "YouTube URL을 입력해주세요."}), 400

    video_id = extract_video_id(url)
    if not video_id:
        return (
            jsonify({"error": "유효하지 않은 YouTube URL입니다."}),
            400,
        )

    try:
        youtube = build("youtube", "v3", developerKey=YOUTUBE_API_KEY)

        video_info = get_video_info(youtube, video_id)
        if not video_info:
            return jsonify({"error": "영상을 찾을 수 없습니다."}), 404

        if video_info["comment_count"] == 0:
            return (
                jsonify({"error": "이 영상은 댓글이 비활성화되어 있습니다."}),
                400,
            )

        comments = get_comments(youtube, video_id, max_comments=200)
        if not comments:
            return jsonify({"error": "댓글을 가져올 수 없습니다."}), 400

        client = OpenAI(api_key=OPENAI_API_KEY)
        analysis = analyze_with_openai(client, comments, video_info)

        lengths = [len(c["text"]) for c in comments]
        likes = [c["like_count"] for c in comments]
        replies = [c["reply_count"] for c in comments]

        stats = {
            "analyzed_count": len(comments),
            "avg_length": round(sum(lengths) / len(lengths)) if lengths else 0,
            "total_comment_likes": sum(likes),
            "max_comment_likes": max(likes) if likes else 0,
            "total_replies": sum(replies),
            "comments_with_likes": sum(1 for l in likes if l > 0),
        }

        return jsonify(
            {
                "video_info": video_info,
                "analysis": analysis,
                "stats": stats,
                "video_id": video_id,
            }
        )

    except HttpError as e:
        try:
            err = json.loads(e.content).get("error", {})
            msg = err.get("message", str(e))
        except Exception:
            msg = str(e)
        return jsonify({"error": f"YouTube API 오류: {msg}"}), 400
    except Exception as e:
        return jsonify({"error": f"분석 중 오류가 발생했습니다: {str(e)}"}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
