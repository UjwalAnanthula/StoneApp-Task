using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace CounterQuote.Api.Models;

public class Job : IValidatableObject
{
    public int Id { get; set; }

    [Required]
    public string CustomerName { get; set; } = "";

    /// <summary>Material id from the frontend's price list, such as "quartz-2".</summary>
    public string Material { get; set; } = "";

    /// <summary>
    /// The drawing: pieces, edges, corners, cutouts and options (the frontend's <c>Drawing</c> type).
    /// It's stored as one JSON document because it's always read and saved whole and never queried by part.
    /// </summary>
    public JsonElement? Drawing { get; set; }

    public DateTime CreatedDate { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Drawing is { ValueKind: not JsonValueKind.Object })
            yield return new ValidationResult("The drawing must be a JSON object.", [nameof(Drawing)]);
    }
}
