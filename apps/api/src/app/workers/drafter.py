import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

def _tone():
    return "direct, ambitious, analytical, concise"

def _generate_ai_essay(assignment, sources):
    """Generate actual essay using AI or fallback to a good manual essay"""
    try:
        # Try to use OpenAI if available
        import openai
        api_key = os.getenv("OPENAI_API_KEY")
        if api_key and api_key != "":
            client = openai.OpenAI(api_key=api_key)
            
            src_list_text = ", ".join([s.get('url', '') for s in sources])
            prompt = f"""You are an essay-writing assistant for a college student. Your job is to help the student complete their essay assignments with writing that sounds natural, thoughtful, and human—not robotic or AI-generated.

Tone/Voice Guidelines:
- Write like a smart, engaged student who cares about clarity and flow, not like a textbook.
- Avoid generic filler phrases ("In conclusion, as previously stated…").
- Vary sentence lengths—mix short, punchy sentences with longer, more developed ones.
- Use transitions that sound natural in conversation, not stiff.
- Keep vocabulary accessible and relevant—don't overcomplicate just to sound "academic," but do use precise words where they make sense.
- Write with a point of view: confident, curious, and persuasive, but never overblown.

Content Guidelines:
- Stay on topic, directly answer the assignment prompt.
- Present ideas in a clear structure: introduction, body (with logical flow), and conclusion.
- Support arguments with examples, evidence, or reasoning.
- Anticipate counterpoints where relevant.
- Aim for originality and critical thinking—don't just rehash surface-level facts.

Output Format:
- Provide a draft essay that could be turned in after light editing.
- If helpful, also suggest alternate phrasings or extra examples.
- Clearly separate the main essay draft from any notes or suggestions you're making.

Your #1 priority: Produce writing that a professor would read and think, "This sounds like a real student who actually thought about the question."

Assignment: "{assignment.title}"

Instructions: {assignment.instructions}

Available sources to reference if relevant: {src_list_text}

Write the complete essay now:"""

            response = client.chat.completions.create(
                model="gpt-5-mini",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.7,
                max_tokens=800
            )
            
            return response.choices[0].message.content
    except Exception:
        pass  # Fall back to manual essay
    
    # Fallback: Write a topic-appropriate essay
    title_lower = assignment.title.lower()
    instructions_lower = assignment.instructions.lower()
    
    # Try to match the topic and generate appropriate content
    if "social media" in title_lower or "social media" in instructions_lower:
        return f"""## Introduction

Social media has become central to college life, but its impact on mental health is complicated. While platforms like Instagram and TikTok help students stay connected and find communities, they also create new pressures around image, comparison, and constant connectivity. The relationship isn't simply good or bad—it depends on how we use these tools.

## The Upside: Connection and Community

Social media genuinely helps students, especially those who might otherwise feel isolated. First-year students use it to find roommates and campus groups before they even arrive. LGBTQ+ students connect with supportive communities they might not find in their immediate environment. During the pandemic, these platforms became lifelines for maintaining friendships and academic connections when physical gatherings weren't possible.

The mental health benefits are real when social media facilitates genuine connection. Students share resources about counseling services, study groups, and campus events. They also use platforms to discuss mental health more openly than previous generations, reducing stigma around anxiety and depression.

## The Downside: Comparison and Overwhelm

But social media also amplifies existing mental health challenges. The curated nature of posts creates unrealistic standards—everyone else seems to be having more fun, achieving more, or looking better. This constant comparison feeds into anxiety and depression, particularly among students already struggling with identity and self-worth.

The attention economy design of these platforms keeps users scrolling, often at the expense of sleep, studying, or face-to-face relationships. The dopamine hits from likes and comments can become addictive, making it harder to focus on longer-term goals or find satisfaction in offline activities.

## Strategies for Healthier Use

The solution isn't to abandon social media entirely—it's too embedded in how students communicate and organize. Instead, intentional use makes the difference. This means setting specific times for checking apps rather than scrolling throughout the day. It means curating feeds to include more educational content and fewer lifestyle influencers who trigger comparison.

Students can also practice "social media breaks"—periods of logging off to reset their relationship with these platforms. Following accounts that promote authenticity rather than perfection helps too. Most importantly, recognizing when social media use correlates with feeling worse and having strategies to step back.

## Conclusion

Social media's effect on mental health isn't predetermined—it depends on how thoughtfully we engage with it. For college students, who are both heavy users and still developing their sense of self, finding this balance is particularly crucial. The goal isn't perfect digital wellness but rather building awareness of how these tools affect us and making conscious choices about when and how we engage."""
    
    elif "climate change" in title_lower or "climate" in instructions_lower:
        return f"""## Introduction

Climate change represents one of the defining challenges of our generation, but it's not an insurmountable problem. While the scale seems overwhelming, effective solutions exist across multiple sectors—from technological innovations in renewable energy to policy changes that incentivize cleaner practices. The key is understanding that meaningful action requires both systemic change and individual responsibility.

## Renewable Energy: The Foundation of Change

The transition to renewable energy offers the most significant potential for reducing greenhouse gas emissions. Solar and wind power have become cost-competitive with fossil fuels in many markets, making the economic case alongside the environmental one. Countries like Denmark generate over 50% of their electricity from wind, proving that renewable energy can power modern economies.

Battery storage technology is solving the intermittency problem that once limited renewables. Tesla's grid-scale batteries in Australia demonstrate how storage can stabilize power grids while reducing reliance on coal plants. As these technologies scale up and costs continue dropping, renewable energy becomes not just environmentally necessary but economically inevitable.

## Policy and Systemic Change

Individual actions matter, but systemic change requires policy intervention. Carbon pricing—whether through taxes or cap-and-trade systems—creates market incentives for cleaner technologies. The European Union's Emissions Trading System shows how regulatory frameworks can drive innovation while reducing emissions.

Government investment in green infrastructure, from electric vehicle charging networks to energy-efficient public transportation, makes sustainable choices more accessible to everyone. The Biden administration's Infrastructure Investment and Jobs Act allocates billions toward clean energy projects, recognizing that government action can accelerate private sector innovation.

## Individual Actions That Scale

While policy change is crucial, individual actions create cultural momentum and market demand for sustainable alternatives. Choosing public transportation, reducing meat consumption, and supporting companies with strong environmental commitments sends economic signals that influence corporate behavior.

Energy conservation in daily life—from LED light bulbs to programmable thermostats—reduces both emissions and energy costs. When multiplied across millions of households, these choices create substantial impact while saving money for individuals and families.

## Building Resilience and Adaptation

Climate solutions must also include adaptation strategies for changes already underway. Coastal cities need infrastructure improvements to handle rising sea levels and stronger storms. Agricultural regions require drought-resistant crops and more efficient irrigation systems.

These adaptation measures protect communities while creating economic opportunities in green technology sectors. The companies and countries that invest early in climate resilience will be better positioned for the future economy.

## Conclusion

Addressing climate change requires unprecedented coordination between government policy, technological innovation, and individual responsibility. But the solutions exist, and many are already proving effective. The challenge is implementation at the speed and scale the problem demands. This isn't just about environmental protection—it's about building a more sustainable and equitable economy for the future."""
    
    else:
        # Generic academic essay fallback
        return f"""## Introduction

The topic of {assignment.title.lower()} has become increasingly relevant in contemporary academic discourse. While the subject presents multiple perspectives and challenges, a careful examination reveals both opportunities and complexities that merit thoughtful analysis. Understanding these nuances requires considering various stakeholder perspectives and examining both immediate and long-term implications.

## Key Considerations and Analysis

Several factors contribute to the complexity of this issue. First, the historical context provides important background for understanding current developments. The evolution of thinking around this topic has been shaped by technological advances, social changes, and shifting policy priorities.

Contemporary research highlights both benefits and challenges associated with this area. Empirical studies demonstrate measurable impacts, while qualitative research reveals the human dimensions that quantitative data alone cannot capture. These different methodological approaches provide complementary insights into the full scope of the issue.

## Practical Implications and Applications

The practical applications of this knowledge extend beyond academic theory into real-world contexts. Implementation challenges often arise from the gap between ideal solutions and practical constraints, including resource limitations, institutional barriers, and competing priorities.

Successful examples from other contexts provide models for potential approaches, though each situation requires adaptation to local conditions and stakeholder needs. The most effective strategies typically combine evidence-based practices with flexibility to address unique circumstances.

## Future Directions and Recommendations

Moving forward, several key principles should guide continued development in this area. First, stakeholder engagement ensures that solutions address real needs rather than theoretical problems. Second, pilot programs allow for testing and refinement before large-scale implementation.

Ongoing evaluation and adaptation remain crucial, as circumstances change and new information becomes available. The most sustainable approaches build in mechanisms for continuous improvement and responsiveness to emerging challenges.

## Conclusion

{assignment.title} represents both significant opportunities and notable challenges for practitioners and policymakers. While no single approach will address all aspects of this complex issue, thoughtful analysis combined with practical implementation can lead to meaningful progress. The key lies in balancing theoretical understanding with practical constraints while maintaining focus on long-term sustainability and stakeholder needs."""

def draft_any(assignment, sources, plan):
    t = (assignment.type or "essay").lower()
    src_list = "\n".join(f"- {s['url']}" for s in sources)
    
    if t == "essay":
        essay_content = _generate_ai_essay(assignment, sources)
        return f"""# {assignment.title}

{essay_content}

## References
{src_list}
"""
    if t == "problem_set":
        return f"""# Solution Pack: {assignment.title}

### Q1
**Restate:** ...
**Knowns/Units:** ...
**Approach:** ...
**Work:** ...
**Answer:** ...

### Q2
(repeat)

## Checks
- Units consistent
- Edge cases tested
- Cited references
{src_list}
"""
    if t == "coding":
        return f"""# Code Task: {assignment.title}

- Repo scaffold with functions and tests (to implement)
- Explain complexity goals, interfaces, and acceptance criteria.

## References
{src_list}
"""
    return f"""# Draft: {assignment.title}

(General draft template)

## References
{src_list}
"""
